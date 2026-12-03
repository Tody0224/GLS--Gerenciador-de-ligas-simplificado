.PHONY: install build run start zip help

NPM = npm.cmd
ZIP_NAME = gls.zip

help:
	@echo Comandos disponiveis:
	@echo   make install  Instala as dependencias
	@echo   make build    Gera o frontend
	@echo   make run      Gera o frontend e inicia a aplicacao
	@echo   make start    Alias de make run
	@echo   make zip      Gera $(ZIP_NAME) apenas com o codigo util para enviar a uma IA

install:
	$(NPM) install

build:
	$(NPM) run build

run: install build
	$(NPM) start

zip:
	-@if exist $(ZIP_NAME) del $(ZIP_NAME)
	tar -a -c -f $(ZIP_NAME) \
		--exclude=node_modules \
		--exclude=dist \
		--exclude=dist-ssr \
		--exclude=coverage \
		--exclude=.git \
		--exclude=.vscode \
		--exclude=.idea \
		--exclude=.env \
		--exclude=.env.local \
		--exclude=package-lock.json \
		--exclude=db.json \
		--exclude=*.zip \
		--exclude=*.tsbuildinfo \
		--exclude=.DS_Store \
		--exclude= node_modules \
		--exclude= .git\
		.
	@echo Arquivo gerado: $(ZIP_NAME)

test:
	$(NPM) test