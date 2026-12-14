package api

import (
	"bytes"
	"encoding/binary"
	"errors"
	"hash/crc32"
	"image"
	"image/png"
	"testing"
)

// pngClaiming returns a few-dozen-byte PNG whose header declares w x h pixels.
func pngClaiming(w, h uint32) []byte {
	var b bytes.Buffer
	b.WriteString("\x89PNG\r\n\x1a\n")
	chunk := func(typ string, data []byte) {
		binary.Write(&b, binary.BigEndian, uint32(len(data)))
		b.WriteString(typ)
		b.Write(data)
		binary.Write(&b, binary.BigEndian, crc32.ChecksumIEEE(append([]byte(typ), data...)))
	}
	ihdr := make([]byte, 13)
	binary.BigEndian.PutUint32(ihdr[0:], w)
	binary.BigEndian.PutUint32(ihdr[4:], h)
	ihdr[8], ihdr[9] = 8, 6
	chunk("IHDR", ihdr)
	chunk("IDAT", []byte{0x78, 0x9c, 0x03, 0x00, 0x00, 0x00, 0x00, 0x01})
	chunk("IEND", nil)
	return b.Bytes()
}

func realPNG(t *testing.T, w, h int) []byte {
	t.Helper()
	var buf bytes.Buffer
	if err := png.Encode(&buf, image.NewRGBA(image.Rect(0, 0, w, h))); err != nil {
		t.Fatal(err)
	}
	return buf.Bytes()
}

func TestDecodeBoundedRefusesHugeCanvas(t *testing.T) {
	bomb := pngClaiming(40000, 40000)
	if _, err := decodeBounded(bomb); !errors.Is(err, errImageTooLarge) {
		t.Fatalf("want errImageTooLarge, got %v", err)
	}
	if img, err := decodeBounded(realPNG(t, 64, 32)); err != nil || img.Bounds().Dx() != 64 {
		t.Fatalf("small image: %v", err)
	}
}

func TestValidateLogoChecksDimensions(t *testing.T) {
	if _, _, ae := validateLogo(pngClaiming(40000, 40000)); ae == nil {
		t.Fatal("oversized logo accepted")
	}
	if _, _, ae := validateLogo(pngClaiming(maxLogoSide+1, 10)); ae == nil {
		t.Fatal("logo wider than the limit accepted")
	}
	if _, _, ae := validateLogo(realPNG(t, 256, 256)); ae != nil {
		t.Fatalf("valid logo rejected: %v", ae.Message)
	}
}

func TestShrinkShareImageSkipsHugeCanvas(t *testing.T) {
	bomb := pngClaiming(40000, 40000)
	out, ct := shrinkShareImage(bomb, "image/png")
	if !bytes.Equal(out, bomb) || ct != "image/png" {
		t.Fatal("expected the original bytes back for an oversized image")
	}
}
