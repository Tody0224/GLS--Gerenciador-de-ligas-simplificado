.PHONY: install setup-showdown build run dev start bundle zip-front zip-back help test

NPM = npm.cmd
BUNDLE_NAME = gls-bundle.md

help:
	@echo Comandos disponiveis:
	@echo   make install         (instala dependencias do app e do Showdown)
	@echo   make setup-showdown  (clona e configura o servidor/cliente Showdown locais)
	@echo   make build           (compila frontend e cliente Showdown)
	@echo   make run             (compila e inicia Showdown + servidor GLS)
	@echo   make dev             (inicia com auto-reload no backend sem precisar fechar)
	@echo   make start           (alias para make run)
	@echo   make test            (executa os testes)
	@echo   make bundle          (gera $(BUNDLE_NAME) com estrutura e codigo completo para IA)
	@echo   make zip-front       (apenas frontend + configs)
	@echo   make zip-back        (apenas servidor + package.json)

install:
	@$(NPM) install
	@powershell.exe -NoProfile -ExecutionPolicy Bypass -Command 'if (Test-Path "showdown/server-sim/package.json") { & $(NPM) --prefix "showdown/server-sim" install }; if (Test-Path "showdown/client-web/package.json") { & $(NPM) --prefix "showdown/client-web" install }'

setup-showdown:
	@powershell.exe -NoProfile -ExecutionPolicy Bypass -Command 'New-Item -ItemType Directory -Path "showdown" -Force | Out-Null; if (-not (Test-Path "showdown/server-sim")) { git clone https://github.com/smogon/pokemon-showdown.git "showdown/server-sim" }; if (-not (Test-Path "showdown/client-web")) { git clone https://github.com/smogon/pokemon-showdown-client.git "showdown/client-web" }; & $(NPM) install ws; & $(NPM) --prefix "showdown/server-sim" install; & $(NPM) --prefix "showdown/client-web" install; if (-not (Test-Path "showdown/server-sim/config/config.js")) { Copy-Item "showdown/server-sim/config/config-example.js" "showdown/server-sim/config/config.js" }; $$cfg = Get-Content "showdown/server-sim/config/config.js" -Raw; if ($$cfg -notmatch "noguestsecurity") { Add-Content "showdown/server-sim/config/config.js" "`nexports.port = 8000;`nexports.noguestsecurity = true;`nexports.nothrottle = true;`nexports.allowrequestingties = true;" }'
	@"$(MAKE)" build

build:
	@powershell.exe -NoProfile -ExecutionPolicy Bypass -Command 'Write-Host "[1/3] Compilando aplicacao..." -NoNewline; $$out = & $(NPM) run build 2>&1; if ($$LASTEXITCODE -ne 0) { Write-Host " ERRO"; $$out | ForEach-Object { Write-Host $$_ }; exit $$LASTEXITCODE }; if (Test-Path "showdown/client-web/build") { Push-Location "showdown/client-web"; try { $$sdOut = node build 2>&1; if ($$LASTEXITCODE -ne 0) { Write-Host " ERRO"; $$sdOut | ForEach-Object { Write-Host $$_ }; exit $$LASTEXITCODE } } finally { Pop-Location }; $$candidates = @("showdown/client-web/play.pokemonshowdown.com/index.html","showdown/client-web/dist/index.html","showdown/client-web/index.html"); $$targetHtml = $$candidates | Where-Object { Test-Path $$_ } | Select-Object -First 1; if ($$targetHtml) { $$html = Get-Content $$targetHtml -Raw; $$headCfg = "<script>window.Config=window.Config||{};window.Config.defaultserver={id:''localhost'',host:''localhost'',port:8000,httpport:8000,altport:8000,registered:false};</script>"; if ($$html -notmatch "defaultserver") { $$html = $$html.Replace("<head>", ("<head>`n" + $$headCfg)) }; if ((Test-Path "showdown/embed-snippet.html") -and ($$html -notmatch "initTournamentEmbed")) { $$snippet = Get-Content "showdown/embed-snippet.html" -Raw; $$html = $$html.Replace("</body>", ($$snippet + "`n</body>")) }; Set-Content $$targetHtml $$html -Encoding UTF8 } }; Write-Host " OK"'

run: build
	@powershell.exe -NoProfile -ExecutionPolicy Bypass -Command '$$procs = @(); try { if (Test-Path "showdown/server-sim/pokemon-showdown") { Write-Host "[2/3] Iniciando simulador Showdown..." -NoNewline; $$procs += Start-Process -FilePath "node" -ArgumentList @("pokemon-showdown","8000","--no-security") -WorkingDirectory "showdown/server-sim" -RedirectStandardOutput "showdown/server-sim.log" -RedirectStandardError "showdown/server-sim.err.log" -WindowStyle Hidden -PassThru; Start-Sleep -Seconds 2; Write-Host " OK" } else { Write-Host "[2/3] Simulador Showdown nao encontrado (rode: make setup-showdown)" }; node server/index.js } finally { foreach ($$p in $$procs) { if ($$p -and -not $$p.HasExited) { Stop-Process -Id $$p.Id -Force -ErrorAction SilentlyContinue } } }'

dev:
	@powershell.exe -NoProfile -ExecutionPolicy Bypass -Command '$$procs = @(); try { if (Test-Path "showdown/server-sim/pokemon-showdown") { Write-Host "[Showdown] Simulador ativo (porta 8000)..." -NoNewline; $$procs += Start-Process -FilePath "node" -ArgumentList @("pokemon-showdown","8000","--no-security") -WorkingDirectory "showdown/server-sim" -RedirectStandardOutput "showdown/server-sim.log" -RedirectStandardError "showdown/server-sim.err.log" -WindowStyle Hidden -PassThru; Start-Sleep -Seconds 2; Write-Host " OK" }; node --watch server/index.js } finally { foreach ($$p in $$procs) { if ($$p -and -not $$p.HasExited) { Stop-Process -Id $$p.Id -Force -ErrorAction SilentlyContinue } } }'

bundle:
	@rm -f "$(BUNDLE_NAME)"
	@powershell.exe -NoProfile -ExecutionPolicy Bypass -Command '$$root=(Get-Location).Path; $$out=Join-Path $$root "$(BUNDLE_NAME)"; $$skipDirs=@("node_modules","dist","dist-ssr","coverage",".git",".vscode",".idea","server-sim","client-web"); $$skipFiles=@(".env",".env.local",".env.example",".gitignore","package-lock.json","Makefile","render.yaml","db.json","$(BUNDLE_NAME)"); $$skipExts=@(".zip",".tsbuildinfo",".md",".log",".map",".bak",".tmp",".png",".jpg",".jpeg",".gif",".webp",".ico",".svg",".woff",".woff2",".ttf",".eot",".mp3",".ogg",".wav",".pdf"); $$files=Get-ChildItem -LiteralPath $$root -Recurse -File | Where-Object { $$rel=$$_.FullName.Substring($$root.Length+1).Replace("\","/"); $$parts=$$rel.Split("/"); $$dirParts=if($$parts.Length -gt 1){$$parts[0..($$parts.Length-2)]}else{@()}; $$inSkip=$$false; foreach($$p in $$dirParts){if($$skipDirs -contains $$p){$$inSkip=$$true;break}}; -not $$inSkip -and ($$skipFiles -notcontains $$_.Name) -and ($$skipExts -notcontains $$_.Extension.ToLower()) -and ($$_.Name -notmatch "\.(test|spec)\.(ts|tsx|js|jsx)$$") } | Sort-Object { $$_.FullName.Substring($$root.Length+1) }; $$langMap=@{".ts"="ts";".tsx"="tsx";".js"="js";".jsx"="jsx";".json"="json";".css"="css";".html"="html";".yml"="yaml";".yaml"="yaml";".sql"="sql";".sh"="bash"}; $$fence=([char]96).ToString()*3; $$bt=([char]96).ToString(); $$sb=New-Object System.Text.StringBuilder; [void]$$sb.AppendLine("# GLS - Bundle Completo do Projeto"); [void]$$sb.AppendLine(""); [void]$$sb.AppendLine("- **Total de arquivos:** " + $$files.Count); [void]$$sb.AppendLine(""); [void]$$sb.AppendLine("## Estrutura de Pastas e Caminhos"); [void]$$sb.AppendLine(""); [void]$$sb.AppendLine($$fence + "text"); foreach($$f in $$files){ [void]$$sb.AppendLine($$f.FullName.Substring($$root.Length+1).Replace("\","/")) }; [void]$$sb.AppendLine($$fence); [void]$$sb.AppendLine(""); [void]$$sb.AppendLine("## Codigo-Fonte"); foreach($$f in $$files){ $$rel=$$f.FullName.Substring($$root.Length+1).Replace("\","/"); $$ext=$$f.Extension.ToLower(); $$lang=if($$langMap.ContainsKey($$ext)){$$langMap[$$ext]}else{""}; [void]$$sb.AppendLine(""); [void]$$sb.AppendLine("---"); [void]$$sb.AppendLine(""); [void]$$sb.AppendLine("### " + $$bt + $$rel + $$bt); [void]$$sb.AppendLine(""); [void]$$sb.AppendLine($$fence + $$lang); [void]$$sb.AppendLine([System.IO.File]::ReadAllText($$f.FullName)); [void]$$sb.AppendLine($$fence) }; [System.IO.File]::WriteAllText($$out, $$sb.ToString(), (New-Object System.Text.UTF8Encoding($$false))); $$kb=[math]::Round((Get-Item $$out).Length / 1KB, 1); Write-Host ("Bundle gerado: $(BUNDLE_NAME) (" + $$files.Count + " arquivos | " + $$kb + " KB)")'

test:
	@$(NPM) test
