package api

import (
	"context"
	"testing"
)

func TestUniqueUsername_FoldsDiacritics(t *testing.T) {
	d := newAPITestDB(t)
	ctx := context.Background()
	cases := []struct{ display, email, want string }{
		{"Ivo Šimić", "", "ivo-simic"},
		{"Zofia Wąsik", "", "zofia-wasik"},
		{"Trần Thị Hà", "", "tran-thi-ha"},
		{"Łukasz Øster", "", "lukasz-oster"},
		{"Иван Петров", "ivan.petrov@example.test", "ivan.petrov"},
	}
	for _, c := range cases {
		tx, err := d.BeginTx(ctx, nil)
		if err != nil {
			t.Fatal(err)
		}
		got, err := uniqueUsername(ctx, tx, c.display, c.email)
		tx.Rollback()
		if err != nil {
			t.Fatal(err)
		}
		if got != c.want {
			t.Errorf("uniqueUsername(%q) = %q, want %q", c.display, got, c.want)
		}
	}
}
