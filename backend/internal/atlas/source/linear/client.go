package linear

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/zcag/tela/backend/internal/atlas/source"
)

const apiURL = "https://api.linear.app/graphql"

type client struct {
	endpoint string
	auth     string
	http     *http.Client
	pageN    int
}

// Personal API keys (lin_api_...) go in the Authorization header as-is; an
// OAuth access token is a Bearer token.
func newClient(endpoint, key string) *client {
	c := &client{endpoint: endpoint, http: &http.Client{Timeout: 30 * time.Second}, pageN: 25}
	switch {
	case key == "":
	case strings.HasPrefix(key, "lin_api_"):
		c.auth = key
	default:
		c.auth = "Bearer " + key
	}
	return c
}

type named struct {
	Name string `json:"name"`
}

type issue struct {
	Identifier    string   `json:"identifier"`
	Title         string   `json:"title"`
	Description   string   `json:"description"`
	CreatedAt     string   `json:"createdAt"`
	UpdatedAt     string   `json:"updatedAt"`
	PriorityLabel string   `json:"priorityLabel"`
	Estimate      *float64 `json:"estimate"`
	State         struct {
		Name string `json:"name"`
		Type string `json:"type"`
	} `json:"state"`
	Assignee *named `json:"assignee"`
	Creator  *named `json:"creator"`
	Project  *named `json:"project"`
	Cycle    *struct {
		Number int    `json:"number"`
		Name   string `json:"name"`
	} `json:"cycle"`
	Parent *struct {
		Identifier string `json:"identifier"`
		Title      string `json:"title"`
	} `json:"parent"`
	Labels struct {
		Nodes []named `json:"nodes"`
	} `json:"labels"`
	Comments struct {
		Nodes []struct {
			Body      string `json:"body"`
			CreatedAt string `json:"createdAt"`
			User      *named `json:"user"`
		} `json:"nodes"`
	} `json:"comments"`
}

const issueFields = `identifier title description createdAt updatedAt priorityLabel estimate
  state { name type } assignee { name } creator { name } project { name }
  cycle { number name } parent { identifier title }
  labels(first: 20) { nodes { name } }
  comments(first: 20) { nodes { body createdAt user { name } } }`

const issuesQuery = `query Issues($filter: IssueFilter, $first: Int!, $after: String) {
  issues(filter: $filter, first: $first, after: $after, orderBy: updatedAt) {
    nodes { ` + issueFields + ` }
    pageInfo { hasNextPage endCursor }
  }
}`

const probeQuery = `query Probe($filter: IssueFilter) {
  issues(filter: $filter, first: 1, orderBy: updatedAt) { nodes { updatedAt } }
}`

const teamQuery = `query Team($key: String!) {
  teams(first: 1, filter: { key: { eq: $key } }) {
    nodes {
      key name
      states(first: 50) { nodes { name type position } }
      labels(first: 100) { nodes { name } }
    }
  }
}`

type team struct {
	Key    string `json:"key"`
	Name   string `json:"name"`
	States struct {
		Nodes []struct {
			Name     string  `json:"name"`
			Type     string  `json:"type"`
			Position float64 `json:"position"`
		} `json:"nodes"`
	} `json:"states"`
	Labels struct {
		Nodes []named `json:"nodes"`
	} `json:"labels"`
}

func (c *client) issues(ctx context.Context, filter map[string]any) ([]issue, error) {
	var out []issue
	var after *string
	for {
		var res struct {
			Issues struct {
				Nodes    []issue `json:"nodes"`
				PageInfo struct {
					HasNextPage bool   `json:"hasNextPage"`
					EndCursor   string `json:"endCursor"`
				} `json:"pageInfo"`
			} `json:"issues"`
		}
		vars := map[string]any{"filter": filter, "first": c.pageN, "after": after}
		if err := c.query(ctx, issuesQuery, vars, &res); err != nil {
			return nil, err
		}
		out = append(out, res.Issues.Nodes...)
		if !res.Issues.PageInfo.HasNextPage || res.Issues.PageInfo.EndCursor == "" {
			return out, nil
		}
		cur := res.Issues.PageInfo.EndCursor
		after = &cur
	}
}

// probe returns one issue matching filter, if any.
func (c *client) probe(ctx context.Context, filter map[string]any) ([]issue, error) {
	var res struct {
		Issues struct {
			Nodes []issue `json:"nodes"`
		} `json:"issues"`
	}
	if err := c.query(ctx, probeQuery, map[string]any{"filter": filter}, &res); err != nil {
		return nil, err
	}
	return res.Issues.Nodes, nil
}

func (c *client) team(ctx context.Context, key string) (team, error) {
	var res struct {
		Teams struct {
			Nodes []team `json:"nodes"`
		} `json:"teams"`
	}
	if err := c.query(ctx, teamQuery, map[string]any{"key": key}, &res); err != nil {
		return team{}, err
	}
	if len(res.Teams.Nodes) == 0 {
		return team{}, fmt.Errorf("linear: no team with key %q visible to this API key", key)
	}
	return res.Teams.Nodes[0], nil
}

// query runs one GraphQL request. Linear reports most failures (bad filter,
// auth, rate limit) as an errors array, sometimes on a 200.
func (c *client) query(ctx context.Context, q string, vars map[string]any, out any) error {
	b, _ := json.Marshal(map[string]any{"query": q, "variables": vars})
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.endpoint, bytes.NewReader(b))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")
	if c.auth != "" {
		req.Header.Set("Authorization", c.auth)
	}
	resp, err := c.http.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	data, err := source.ReadResponse(resp.Body)
	if err != nil {
		return err
	}
	var env struct {
		Data   json.RawMessage `json:"data"`
		Errors []struct {
			Message string `json:"message"`
		} `json:"errors"`
	}
	if err := json.Unmarshal(data, &env); err != nil {
		return fmt.Errorf("linear: http %d: %s", resp.StatusCode, snippet(data))
	}
	if len(env.Errors) > 0 {
		return fmt.Errorf("linear: http %d: %s", resp.StatusCode, env.Errors[0].Message)
	}
	if resp.StatusCode >= 400 {
		return fmt.Errorf("linear: http %d: %s", resp.StatusCode, snippet(data))
	}
	return json.Unmarshal(env.Data, out)
}

func snippet(b []byte) string {
	s := strings.TrimSpace(string(b))
	if len(s) > 200 {
		s = s[:200]
	}
	return s
}
