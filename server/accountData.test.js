import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

let server;
let dataDir;
let baseUrl;

async function startServer() {
  const listener = net.createServer();
  await new Promise((resolve) => listener.listen(0, '127.0.0.1', resolve));
  const port = listener.address().port;
  await new Promise((resolve, reject) => listener.close((error) => error ? reject(error) : resolve()));
  baseUrl = `http://127.0.0.1:${port}`;
  server = spawn(process.execPath, [path.join('server', 'index.js')], {
    env: { ...process.env, PORT: String(port), DATA_DIR: dataDir, DATABASE_URL: '' },
    stdio: 'ignore',
  });
  for (let attempt = 0; attempt < 100; attempt++) {
    if (server.exitCode !== null) throw new Error('Servidor de teste encerrou inesperadamente.');
    try {
      if ((await fetch(`${baseUrl}/api/health`)).ok) return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  }
  throw new Error('Servidor de teste não iniciou.');
}

async function stopServer() {
  if (!server || server.exitCode !== null) return;
  await new Promise((resolve) => {
    server.once('exit', resolve);
    server.kill();
  });
}

beforeAll(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gls-account-test-'));
  await startServer();
});

afterAll(async () => {
  await stopServer();
  if (dataDir) fs.rmSync(dataDir, { recursive: true, force: true });
});

describe('account data API', () => {
  it('authenticates, isolates accounts, rejects stale writes and survives a restart', async () => {
    async function login(username) {
      const response = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password: '1234' }),
      });
      expect(response.status).toBe(200);
      return (await response.json()).session;
    }
    const user = await login('treinador');
    const other = await login('cynthia');
    const headers = { Authorization: `Bearer ${user.token}`, 'Content-Type': 'application/json' };
    const data = {
      teams: { one: { id: 'one', ownerUserId: user.userId, name: 'Equipe' } },
      regulations: { rule: { id: 'rule', ownerUserId: user.userId, name: 'Regulação' } },
    };
    expect((await fetch(`${baseUrl}/api/account-data`)).status).toBe(401);
    const put = () => fetch(`${baseUrl}/api/account-data`, {
      method: 'PUT', headers, body: JSON.stringify({ revision: 0, data }),
    });
    expect((await put()).status).toBe(200);
    expect((await put()).status).toBe(409);
    const otherResponse = await fetch(`${baseUrl}/api/account-data`, {
      headers: { Authorization: `Bearer ${other.token}` },
    });
    expect((await otherResponse.json()).data).toEqual({ teams: {}, regulations: {} });
    await stopServer();
    await startServer();
    const restored = await fetch(`${baseUrl}/api/account-data`, { headers });
    expect(await restored.json()).toMatchObject({ revision: 1, data });
    const deleted = { ...data, teams: { one: null } };
    const deleteResponse = await fetch(`${baseUrl}/api/account-data`, {
      method: 'PUT', headers, body: JSON.stringify({ revision: 1, data: deleted }),
    });
    expect(deleteResponse.status).toBe(200);
    const afterDelete = await fetch(`${baseUrl}/api/account-data`, { headers });
    expect((await afterDelete.json()).data.teams.one).toBeNull();
    expect((await fetch(`${baseUrl}/api/account-session`, { method: 'DELETE', headers })).status).toBe(200);
    expect((await fetch(`${baseUrl}/api/account-data`, { headers })).status).toBe(401);
  });

  it('authenticates proposal actions, allowing only the author to cancel and the organizer to delete', async () => {
    async function login(username) {
      const response = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password: '1234' }),
      });
      return (await response.json()).session;
    }
    const owner = await login('treinador');
    const author = await login('cynthia');
    const other = await login('red');
    const tournament = {
      id: 'vote-test', status: 'inscricoes_abertas', format: 'standard',
      organizerUserId: owner.userId,
      regulationSnapshot: { ruleType: 'allow_all_except_banned', allowedPokemonIds: [], bannedPokemonIds: [] },
      participants: [{ userId: author.userId }, { userId: other.userId }, { userId: owner.userId }],
    };
    const url = `${baseUrl}/api/tournaments/${tournament.id}`;
    const put = await fetch(url, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tournament }),
    });
    expect(put.status).toBe(200);
    const action = (suffix, user, body = {}) => fetch(`${url}/pokemon-proposals${suffix}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(user ? { Authorization: `Bearer ${user.token}` } : {}) },
      body: JSON.stringify(body),
    });
    expect((await action('', null, { userId: author.userId, pokemonId: 25, action: 'ban' })).status).toBe(401);
    const created = await action('', author, { userId: owner.userId, pokemonId: 25, action: 'ban' });
    const proposal = (await created.json()).tournament.pokemonBanProposals[0];
    expect(proposal.proposedByUserId).toBe(author.userId);
    expect((await action(`/${proposal.id}/cancel`, other, { userId: author.userId })).status).toBe(403);
    expect((await action(`/${proposal.id}/delete`, author, { userId: owner.userId })).status).toBe(403);
    const cancelled = await action(`/${proposal.id}/cancel`, author);
    expect((await cancelled.json()).tournament.pokemonBanProposals[0].status).toBe('cancelled');
    const deleted = await action(`/${proposal.id}/delete`, owner);
    expect((await deleted.json()).tournament.pokemonBanProposals).toEqual([]);
  });

  it('requires organizer auth to delete a tournament and prevents stale PUT resurrection across restarts', async () => {
    async function login(username) {
      const response = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password: '1234' }),
      });
      return (await response.json()).session;
    }
    const owner = await login('treinador');
    const other = await login('cynthia');
    const tournament = {
      id: 'delete-tombstone-test',
      name: 'Copa Efêmera',
      status: 'inscricoes_abertas',
      format: 'standard',
      organizerUserId: owner.userId,
      regulationSnapshot: { ruleType: 'allow_all_except_banned', allowedPokemonIds: [], bannedPokemonIds: [] },
      participants: [{ userId: owner.userId }, { userId: other.userId }],
      matches: [],
    };
    const url = `${baseUrl}/api/tournaments/${tournament.id}`;
    expect((await fetch(url, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tournament }),
    })).status).toBe(200);

    expect((await fetch(url, { method: 'DELETE' })).status).toBe(401);
    expect((await fetch(url, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${other.token}` },
    })).status).toBe(403);
    expect((await fetch(url, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${owner.token}` },
    })).status).toBe(200);

    const listAfterDelete = await (await fetch(`${baseUrl}/api/tournaments`)).json();
    expect(listAfterDelete.tournaments.some((t) => t.id === tournament.id)).toBe(false);

    expect((await fetch(url, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tournament }),
    })).status).toBe(410);

    await stopServer();
    await startServer();
    const restartedUrl = `${baseUrl}/api/tournaments/${tournament.id}`;

    expect((await fetch(restartedUrl, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tournament }),
    })).status).toBe(410);

    const listAfterRestart = await (await fetch(`${baseUrl}/api/tournaments`)).json();
    expect(listAfterRestart.tournaments.some((t) => t.id === tournament.id)).toBe(false);
  });
});
