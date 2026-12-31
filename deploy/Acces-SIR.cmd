@echo off
setlocal
set "PHP=C:\wamp64\bin\php\php8.5.13\php.exe"
set "TOOL=C:\wamp64\projets-prives\SIR-DISTRIBUTION\api\access.php"
echo Acces de test local SDDV - saisie terrain - validite 8 heures
echo Le renouvellement invalide le jeton precedent de ce compte de test.
choice /c ON /m "Generer un jeton"
if errorlevel 2 exit /b
"%PHP%" "%TOOL%" rotate sir.local.terrain || "%PHP%" "%TOOL%" sir.local.terrain submit SDDV
pause
