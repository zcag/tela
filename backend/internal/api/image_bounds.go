package api

import (
	"bytes"
	"errors"
	"image"
	_ "image/gif"
)

// Decoders size their pixel buffer from the header before reading any pixel
// data, so a small file can claim a canvas of gigabytes. Everything tela decodes
// from stored bytes goes through decodeBounded, which reads the header first.
const (
	maxDecodePixels = 24_000_000 // about a 6000x4000 photo, ~96 MB as RGBA
	maxLogoSide     = 4096
)

var errImageTooLarge = errors.New("image dimensions are too large")

func imageSize(data []byte) (w, h int, err error) {
	cfg, _, err := image.DecodeConfig(bytes.NewReader(data))
	if err != nil {
		return 0, 0, err
	}
	return cfg.Width, cfg.Height, nil
}

func decodeBounded(data []byte) (image.Image, error) {
	w, h, err := imageSize(data)
	if err != nil {
		return nil, err
	}
	if w <= 0 || h <= 0 || int64(w)*int64(h) > maxDecodePixels {
		return nil, errImageTooLarge
	}
	img, _, err := image.Decode(bytes.NewReader(data))
	return img, err
}
