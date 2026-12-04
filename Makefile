.PHONY: install build run start zip zip-front zip-back help test

NPM = npm.cmd
ZIP_NAME = gls.zip

help:
	@echo Comandos disponiveis:
	@echo   make install
	@echo   make build
	@echo   make run      (compila e inicia)
	@echo   make start
	@echo   make zip        (projeto limpo para IA, abaixo de 1 MB)
	@echo   make zip-front  (apenas frontend + configs)
	@echo   make zip-back   (apenas servidor + package.json)

install:
	$(NPM) install

build:
	$(NPM) run build

run: build
	$(NPM) start

start: run

zip:
	rm -f "$(ZIP_NAME)"
	powershell.exe -NoProfile -ExecutionPolicy Bypass -Command '$$root=(Get-Location).Path; $$zip=Join-Path $$root "$(ZIP_NAME)"; $$tmp=Join-Path $$env:TEMP ("gls-"+[guid]::NewGuid()); New-Item -ItemType Directory -Path $$tmp | Out-Null; $$skipRoot=@("node_modules","dist","dist-ssr","coverage",".git",".vscode",".idea",".env",".env.local",".env.example",".gitignore","gls.zip","gls-front.zip","gls-back.zip","package-lock.json","Makefile","render.yaml"); Get-ChildItem -LiteralPath $$root -Force | Where-Object { $$_.Name -notin $$skipRoot -and $$_.Extension -notin @(".zip",".tsbuildinfo",".md",".log") } | ForEach-Object { Copy-Item -LiteralPath $$_.FullName -Destination $$tmp -Recurse -Force }; Get-ChildItem -LiteralPath $$tmp -Recurse -Force | Where-Object { -not $$_.PSIsContainer -and ($$_.Name -eq "db.json" -or $$_.Name -like "*.test.ts" -or $$_.Name -like "*.test.tsx" -or $$_.Name -like "*.spec.ts" -or $$_.Name -like "*.spec.tsx" -or $$_.Extension -in @(".map",".log",".bak",".tmp")) } | Remove-Item -Force; Get-ChildItem -LiteralPath $$tmp -Recurse -Directory | Sort-Object { $$_.FullName.Length } -Descending | Where-Object { (Get-ChildItem -LiteralPath $$_.FullName -Force | Measure-Object).Count -eq 0 } | Remove-Item -Force; $$files=Get-ChildItem -LiteralPath $$tmp -Recurse -File; $$kb=[math]::Round(($$files | Measure-Object -Property Length -Sum).Sum / 1KB, 1); Compress-Archive -Path (Join-Path $$tmp "*") -DestinationPath $$zip -Force; Remove-Item $$tmp -Recurse -Force; Write-Host ("ZIP gerado: $(ZIP_NAME) (" + $$files.Count + " arquivos | " + $$kb + " KB descompactados)")'

zip-front:
	rm -f "gls-front.zip"
	powershell.exe -NoProfile -ExecutionPolicy Bypass -Command '$$root=(Get-Location).Path; $$zip=Join-Path $$root "gls-front.zip"; $$tmp=Join-Path $$env:TEMP ("gls-front-"+[guid]::NewGuid()); New-Item -ItemType Directory -Path $$tmp | Out-Null; @("src","index.html","package.json","tsconfig.json","vite.config.ts","tailwind.config.js","postcss.config.js") | ForEach-Object { $$p=Join-Path $$root $$_; if (Test-Path $$p) { Copy-Item -LiteralPath $$p -Destination $$tmp -Recurse -Force } }; Get-ChildItem -LiteralPath $$tmp -Recurse -Force | Where-Object { -not $$_.PSIsContainer -and ($$_.Name -like "*.test.ts*" -or $$_.Name -like "*.spec.ts*") } | Remove-Item -Force; $$files=Get-ChildItem -LiteralPath $$tmp -Recurse -File; $$kb=[math]::Round(($$files | Measure-Object -Property Length -Sum).Sum / 1KB, 1); Compress-Archive -Path (Join-Path $$tmp "*") -DestinationPath $$zip -Force; Remove-Item $$tmp -Recurse -Force; Write-Host ("ZIP gerado: gls-front.zip (" + $$files.Count + " arquivos | " + $$kb + " KB descompactados)")'

zip-back:
	rm -f "gls-back.zip"
	powershell.exe -NoProfile -ExecutionPolicy Bypass -Command '$$root=(Get-Location).Path; $$zip=Join-Path $$root "gls-back.zip"; $$tmp=Join-Path $$env:TEMP ("gls-back-"+[guid]::NewGuid()); New-Item -ItemType Directory -Path $$tmp | Out-Null; @("server","package.json") | ForEach-Object { $$p=Join-Path $$root $$_; if (Test-Path $$p) { Copy-Item -LiteralPath $$p -Destination $$tmp -Recurse -Force } }; Get-ChildItem -LiteralPath $$tmp -Recurse -Force | Where-Object { -not $$_.PSIsContainer -and $$_.Name -eq "db.json" } | Remove-Item -Force; $$files=Get-ChildItem -LiteralPath $$tmp -Recurse -File; $$kb=[math]::Round(($$files | Measure-Object -Property Length -Sum).Sum / 1KB, 1); Compress-Archive -Path (Join-Path $$tmp "*") -DestinationPath $$zip -Force; Remove-Item $$tmp -Recurse -Force; Write-Host ("ZIP gerado: gls-back.zip (" + $$files.Count + " arquivos | " + $$kb + " KB descompactados)")'

test:
	$(NPM) test