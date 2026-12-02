.PHONY: install build run start help

NPM = npm.cmd

help:
	@echo Comandos disponiveis:
	@echo   make install  Instala as dependencias
	@echo   make build    Gera o frontend
	@echo   make run      Gera o frontend e inicia a aplicacao
	@echo   make start    Alias de make run

install:
	$(NPM) install

build:
	$(NPM) run build

run: build
	$(NPM) start

start: run
