@echo off
set "GODOT_EXE=E:\Godot_v4.6.2-stable_mono_win64\Godot_v4.6.2-stable_mono_win64\Godot_v4.6.2-stable_mono_win64_console.exe"
pushd "%~dp0"
"%GODOT_EXE%" --path .
popd
