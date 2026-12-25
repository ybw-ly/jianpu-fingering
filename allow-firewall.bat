@echo off
rem Allow inbound TCP 18800 (jianpu-fingering) so the iPad on the same Wi-Fi can open http://<PC-IP>:18800/score
rem Needs "Run as administrator"
netsh advfirewall firewall delete rule name="jianpu-fingering-18800" >nul 2>&1
netsh advfirewall firewall add rule name="jianpu-fingering-18800" dir=in action=allow protocol=TCP localport=18800 profile=any
echo.
echo Done. Current LAN addresses:
ipconfig | findstr /i "IPv4"
echo.
pause
