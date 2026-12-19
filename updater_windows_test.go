//go:build windows

package main

import (
	"os"
	"os/exec"
	"path/filepath"
	"testing"

	"golang.org/x/sys/windows"
)

func TestLockedInstallerCannotBeSwapped(t *testing.T) {
	dir, err := newUpdateDir()
	if err != nil {
		t.Fatal(err)
	}
	defer os.RemoveAll(dir)

	// Any real program will do as the installer.
	system, err := windows.GetSystemDirectory()
	if err != nil {
		t.Fatal(err)
	}
	program, err := os.ReadFile(filepath.Join(system, "whoami.exe"))
	if err != nil {
		t.Fatal(err)
	}
	path := filepath.Join(dir, "setup.exe")
	if err := os.WriteFile(path, program, 0o600); err != nil {
		t.Fatal(err)
	}

	locked, final, err := openLocked(path)
	if err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, []byte("swapped"), 0o600); err == nil {
		t.Error("the locked installer was overwritten")
	}
	if err := os.Rename(path, path+".old"); err == nil {
		t.Error("the locked installer was moved")
	}
	if err := os.Remove(path); err == nil {
		t.Error("the locked installer was deleted")
	}
	if err := os.Rename(dir, dir+"-moved"); err == nil {
		t.Error("the folder of the locked installer was moved")
	}
	if err := exec.Command(final).Run(); err != nil {
		t.Errorf("the locked installer does not run: %v", err)
	}
	if err := locked.Close(); err != nil {
		t.Fatal(err)
	}
	if err := os.Remove(path); err != nil {
		t.Errorf("the installer is still locked after closing it: %v", err)
	}
}
