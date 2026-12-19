//go:build !windows

package main

import (
	"errors"
	"os"
)

func newUpdateDir() (string, error) {
	return os.MkdirTemp("", "masar-update-")
}

func openLocked(path string) (*os.File, string, error) {
	file, err := os.Open(path)
	return file, path, err
}

func launchInstaller(string) error {
	return errors.New("in-app updates are only supported on Windows")
}
