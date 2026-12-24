import { cpSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
import { runPackCli } from '../src/lib/adventures/packCli';
import { CAMPAIGN, DM, PLAYER, WIZARD } from './ids';
import { localStack } from './local';
import { signedIn } from './session';

/** The full example of docs/adventure-templates, from the folder to the table. */
test('the example adventure is packed, installed and played', async ({ browser, baseURL }) => {
  const dir = mkdtempSync(join(tmpdir(), 'mina-'));
  cpSync(join(__dirname, '../../docs/adventure-templates/exemplo-completo'), dir, { recursive: true });
  const file = join(dir, 'mina.dndmod');
  expect(runPackCli([dir, file, '--draw-maps'], { out: () => {}, err: () => {} })).toBe(0);

  const dm = await (await signedIn(browser, DM.email, baseURL!)).newPage();
  const player = await (await signedIn(browser, PLAYER.email, baseURL!)).newPage();
  await dm.goto(`/campaigns/${CAMPAIGN}/adventures/install`);
  await dm.locator('input[type=file]').setInputFiles(file);
  await expect(dm.getByText('dark ambient light · 33 walls, 4 doors, 1 window, 4 lights')).toBeVisible();
  await dm.getByRole('button', { name: 'Install adventure' }).click();
  await expect(dm.getByText('Placed 54 wall segments and 6 lights.', { exact: false })).toBeVisible();

  // The game master: numbered pins, light marks, and the note of a token when it is selected.
  await dm.getByRole('link', { name: 'Open the starting scene' }).click();
  await expect(dm.getByTestId('pin-marker')).toHaveCount(3);
  await expect(dm.getByTestId('light-marker')).toHaveCount(4);
  await dm.getByTestId('scene-notes').locator('summary').click();
  await expect(dm.getByTestId('scene-pin').first()).toContainText('1. Porta emperrada');
  await dm.getByRole('img', { name: 'Dalva, a mineradora', exact: true }).click();
  await expect(dm.getByTestId('token-gm-note')).toContainText('Conhece um atalho');
  await dm.getByLabel('Show the pins on the map', { exact: false }).uncheck();
  await expect(dm.getByTestId('pin-marker')).toHaveCount(0);

  // The player: the map, without anything that is only for the game master.
  const url = new URL(dm.url());
  const mapId = url.pathname.split('/').pop()!;
  const { url: api, serviceKey } = localStack();
  const db = createClient(api, serviceKey, { auth: { persistSession: false } });
  const { error } = await db.from('tokens').insert({
    map_id: mapId, campaign_id: CAMPAIGN, kind: 'player', label: 'Miralda', character_id: WIZARD, owner_user_id: PLAYER.id,
    creature_size: 'medium', grid_col: 3, grid_row: 12, created_by: DM.id,
  });
  expect(error).toBeNull();
  await player.goto(url.pathname);
  // She has no portrait, so the token shows her initials.
  await expect(player.getByText('MI', { exact: true })).toBeVisible();
  await expect(player.getByTestId('pin-marker')).toHaveCount(0);
  await expect(player.getByTestId('scene-notes')).toHaveCount(0);
  await expect(player.getByRole('img', { name: 'Goblin guarda 1', exact: true })).toHaveCount(0);
  if (process.env.SHOTS) {
    await dm.getByLabel('Show the pins on the map', { exact: false }).check();
    await dm.reload();
    await dm.getByRole('img', { name: 'Dalva, a mineradora', exact: true }).click();
    await dm.waitForTimeout(1500);
    await dm.screenshot({ path: `${process.env.SHOTS}/mestre.png` });
    await player.screenshot({ path: `${process.env.SHOTS}/jogador.png` });
  }
  await dm.context().close();
  await player.context().close();
});
