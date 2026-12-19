//go:build windows

package main

import (
	"crypto/rand"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"unsafe"

	"golang.org/x/sys/windows"
)

// newUpdateDir creates an empty folder with an unpredictable name for the installer.
// When Masar runs as administrator, only administrators can open the folder, so a program
// without those rights cannot put files next to an installer that is about to run with them.
func newUpdateDir() (string, error) {
	if !windows.GetCurrentProcessToken().IsElevated() {
		return os.MkdirTemp("", "masar-update-")
	}
	sd, err := windows.SecurityDescriptorFromString("O:BAD:P(A;OICI;FA;;;SY)(A;OICI;FA;;;BA)")
	if err != nil {
		return "", err
	}
	dir := filepath.Join(os.TempDir(), "masar-update-"+rand.Text())
	name, err := windows.UTF16PtrFromString(dir)
	if err != nil {
		return "", err
	}
	sa := windows.SecurityAttributes{SecurityDescriptor: sd}
	sa.Length = uint32(unsafe.Sizeof(sa))
	if err := windows.CreateDirectory(name, &sa); err != nil {
		return "", fmt.Errorf("could not create the update folder: %w", err)
	}
	return dir, nil
}

// openLocked opens a file so that no program can change, replace, move or delete it until the
// returned file is closed. Reading and running it still work. The returned path has no links in
// it, so it keeps naming the locked file.
func openLocked(path string) (*os.File, string, error) {
	name, err := windows.UTF16PtrFromString(path)
	if err != nil {
		return nil, "", err
	}
	h, err := windows.CreateFile(name, windows.GENERIC_READ, windows.FILE_SHARE_READ, nil, windows.OPEN_EXISTING, windows.FILE_ATTRIBUTE_NORMAL, 0)
	if err != nil {
		return nil, "", err
	}
	file := os.NewFile(uintptr(h), path)

	buf := make([]uint16, windows.MAX_LONG_PATH)
	n, err := windows.GetFinalPathNameByHandle(h, &buf[0], uint32(len(buf)), 0)
	if err != nil || n == 0 || int(n) >= len(buf) {
		_ = file.Close()
		return nil, "", errors.New("could not resolve the installer path")
	}
	final := windows.UTF16ToString(buf[:n])
	if unc, ok := strings.CutPrefix(final, `\\?\UNC\`); ok {
		final = `\\` + unc
	} else {
		final = strings.TrimPrefix(final, `\\?\`)
	}
	return file, final, nil
}

// launchInstaller starts the NSIS installer through ShellExecute so Windows can show the
// UAC elevation prompt. When Masar is an installed copy (uninstall.exe sits next to it),
// the update runs silently into the same folder and relaunches Masar afterwards.
// Portable/dev copies get the regular interactive setup wizard instead.
func launchInstaller(installerPath string) error {
	args := ""
	if exe, err := os.Executable(); err == nil {
		installDir := filepath.Dir(exe)
		if _, err := os.Stat(filepath.Join(installDir, "uninstall.exe")); err == nil {
			// NSIS requires /D to be the last argument and unquoted, even with spaces.
			args = "/S /RELAUNCH /D=" + installDir
		}
	}
	err := runElevated(installerPath, args)
	if errors.Is(err, windows.ERROR_CANCELLED) {
		return errors.New("the update was cancelled at the Windows permission prompt")
	}
	return err
}

// shellExecuteInfo is SHELLEXECUTEINFOW.
type shellExecuteInfo struct {
	size         uint32
	mask         uint32
	hwnd         uintptr
	verb         *uint16
	file         *uint16
	parameters   *uint16
	directory    *uint16
	show         int32
	instApp      uintptr
	idList       uintptr
	class        *uint16
	keyClass     uintptr
	hotKey       uint32
	iconOrScreen uintptr
	process      uintptr
}

var procShellExecuteEx = windows.NewLazySystemDLL("shell32.dll").NewProc("ShellExecuteExW")

// runElevated starts a program as administrator and returns once it has started, or once the
// user has refused. Windows' plain ShellExecute may return earlier.
func runElevated(path, args string) error {
	const seeMaskNoAsync = 0x100

	// The working folder is not the download folder, which other programs may be able to write to.
	system, err := windows.GetSystemDirectory()
	if err != nil {
		return err
	}
	info := shellExecuteInfo{mask: seeMaskNoAsync, show: windows.SW_SHOWNORMAL}
	info.size = uint32(unsafe.Sizeof(info))
	for _, field := range []struct {
		to    **uint16
		value string
	}{{&info.verb, "runas"}, {&info.file, path}, {&info.parameters, args}, {&info.directory, system}} {
		if *field.to, err = windows.UTF16PtrFromString(field.value); err != nil {
			return err
		}
	}
	if ok, _, callErr := procShellExecuteEx.Call(uintptr(unsafe.Pointer(&info))); ok == 0 {
		return callErr
	}
	return nil
}
