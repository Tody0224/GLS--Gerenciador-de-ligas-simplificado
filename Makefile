.PHONY: help install build dev dev-client start watch test clean

NPM ?= npm

help:
	@echo "Comandos disponiveis:"
	@echo "  make install     Instala as dependencias do projeto"
	@echo "  make build       Executa o TypeScript e gera o build de producao em dist/"
	@echo "  make dev         Compila o frontend e inicia o servidor em http://localhost:3000"
	@echo "  make dev-client  Inicia o Vite em modo de desenvolvimento com hot reload"
	@echo "  make start       Inicia o servidor Express servindo a API e dist/"
	@echo "  make watch       Inicia o servidor Express com auto-reload (node --watch)"
	@echo "  make test        Executa a suite de testes (Vitest)"
	@echo "  make clean       Remove arquivos de build e caches locais temporarios"

install:
	$(NPM) install

build:
	$(NPM) run build

dev:
	$(NPM) run dev

dev-client:
	$(NPM) run dev:client

start:
	$(NPM) start

watch:
	node --watch server/index.js

test:
	$(NPM) test

clean:
	rm -rf dist dist-ssr coverage gls-bundle.md server/data/*.tmp
