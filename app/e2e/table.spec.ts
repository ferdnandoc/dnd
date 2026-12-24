import { expect, test, type Page } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
import { BRIGHT_MAP, CAMPAIGN, DARK_MAP, DM, PLAYER, WIZARD } from './ids';
import { localStack } from './local';
import { signedIn } from './session';
import { wav } from './wav';

const map = (id: string) => `/campaigns/${CAMPAIGN}/maps/${id}`;

/** The table as the game master and a player see it, in two browsers. */
let dm: Page;
let player: Page;

test.beforeEach(async ({ browser, baseURL }) => {
  dm = await (await signedIn(browser, DM.email, baseURL!)).newPage();
  player = await (await signedIn(browser, PLAYER.email, baseURL!)).newPage();
});

test.afterEach(async () => {
  await dm.context().close();
  await player.context().close();
});

/** Resolves when Realtime accepted (or refused) the channel; throws when it refused. Call before opening the page. */
function subscribed(page: Page, channel: string): Promise<void> {
  return new Promise((resolve, reject) => {
    page.on('websocket', (socket) =>
      socket.on('framereceived', ({ payload }) => {
        const text = String(payload);
        if (!text.includes(`realtime:${channel}`) || !text.includes('"system"')) return;
        if (text.includes('"status":"ok"')) resolve();
        else reject(new Error(text));
      }),
    );
  });
}

/** Page coordinates of the middle of a map square. */
async function square(page: Page, name: string, col: number, row: number) {
  const box = (await page.getByRole('img', { name, exact: true }).boundingBox())!;
  return [box.x + ((col + 0.5) * box.width) / 20, box.y + ((row + 0.5) * box.height) / 14] as const;
}

/** The local database without RLS, to prepare a map and to read what was really saved. */
function admin() {
  const { url, serviceKey } = localStack();
  return createClient(url, serviceKey, { auth: { persistSession: false } });
}

/** The game master opens the map, rolls everyone's initiative and starts the first round. */
async function startFight(id: string) {
  await dm.goto(map(id));
  await dm.getByRole('button', { name: 'Set up combat' }).click();
  await dm.getByRole('button', { name: 'Roll all' }).click();
  await expect(dm.getByText('Everyone has initiative', { exact: false })).toBeVisible();
  await dm.getByRole('button', { name: 'Start round 1' }).click();
  await expect(dm.getByRole('button', { name: 'Next turn' })).toBeVisible();
}

test('the sheet shows the rolls of spells saved without a configuration', async () => {
  await player.goto(`/campaigns/${CAMPAIGN}/characters/${WIZARD}`);
  await expect(player.getByText('2d10').first()).toBeVisible(); // Fire Bolt at level 5
  await expect(player.getByText('8d6').first()).toBeVisible(); // Fireball
});

test('a player is told when the table moves to another map', async () => {
  const live = subscribed(player, 'map-strip-0');
  await Promise.all([dm.goto(map(DARK_MAP)), player.goto(map(BRIGHT_MAP))]);
  await live;
  const link = player.getByRole('link', { name: 'Go there' });
  await expect(link).toHaveCount(0);
  await dm.getByRole('button', { name: 'Make this the active map' }).click();
  await expect(link).toBeVisible();
  await expect(player).toHaveURL(new RegExp(BRIGHT_MAP));
  await link.click();
  await expect(player).toHaveURL(new RegExp(DARK_MAP));
});

test('the game master deletes a token from the confirmation over the map', async () => {
  await dm.goto(map(BRIGHT_MAP));
  const token = dm.getByRole('img', { name: 'Goblin C', exact: true });
  await expect(token).toBeVisible();
  await dm.mouse.click(...(await square(dm, 'Patio claro', 9, 8)));
  await dm.keyboard.press('Delete');
  const confirm = dm.getByRole('alertdialog');
  await expect(confirm.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await confirm.getByRole('button', { name: 'Delete' }).click();
  await expect(token).toHaveCount(0);
});

test('a fireball hits the three goblins with one damage roll', async () => {
  await startFight(DARK_MAP);

  await player.goto(map(DARK_MAP));
  // Both characters belong to this player, and their panels follow the initiative that was just rolled.
  const miralda = player.getByRole('region', { name: 'Attack with Miralda' });
  await miralda.getByLabel('Target').first().selectOption({ label: 'Goblin A - 25 ft' });
  await miralda.getByRole('button', { name: 'Cast at 3 targets' }).click();
  await expect(player.getByText('DC 15 DEX save')).toHaveCount(5); // the Fireball and Web rows and one card per goblin
  await expect(player.getByText('Miralda: Fireball damage (fire)')).toHaveCount(1);
});

test('a web lands on the point chosen on the map', async () => {
  await startFight(BRIGHT_MAP);
  await player.goto(map(BRIGHT_MAP));
  const web = player.getByRole('region', { name: 'Attack with Miralda' }).getByRole('listitem').filter({ has: player.getByLabel('Slot level for Web') });
  await expect(web.getByRole('button', { name: 'Cast at 0 targets' })).toBeDisabled();

  await web.getByRole('button', { name: 'Choose the point on the map' }).click();
  await player.mouse.move(...(await square(player, 'Patio claro', 8, 4)));
  await expect(player.getByTestId('spell-area').locator('rect')).toHaveCount(16);
  await player.mouse.click(...(await square(player, 'Patio claro', 8, 4)));
  await expect(web.getByRole('button', { name: 'Cast at 1 target' })).toBeVisible();

  await web.getByRole('button', { name: 'Move the cube' }).click();
  await player.mouse.click(...(await square(player, 'Patio claro', 9, 5)));
  await expect(web.getByLabel('Goblin A')).toBeChecked();
  await expect(web.getByLabel('Goblin B')).toBeChecked();
  await web.getByRole('button', { name: 'Cast at 2 targets' }).click();
  await expect(player.getByTestId('spell-area')).toHaveCount(0);
  await expect(player.getByText('casts Web at').filter({ visible: true }).first()).toBeVisible();
  await expect(player.getByText('Miralda: Web damage')).toHaveCount(0); // only burning webs hurt

  // The game master does the same with a monster, whose panel has to stay open while the map is clicked.
  await dm.mouse.click(...(await square(dm, 'Patio claro', 9, 6)));
  const spell = dm.getByTestId('monster-spell-cast');
  await spell.locator('summary').click();
  await spell.getByLabel('Spell name').fill('Slow');
  await spell.getByRole('button', { name: 'Search spells' }).click();
  await spell.getByRole('button', { name: /^Slow/ }).first().click();
  await spell.getByRole('button', { name: 'Choose the point on the map' }).click();
  await dm.mouse.click(...(await square(dm, 'Patio claro', 4, 7)));
  await expect(spell.getByLabel('Miralda')).toBeChecked();
  await expect(spell.getByLabel('Tobin')).toBeChecked();
  await expect(spell.getByRole('button', { name: 'Slow at 2 targets' })).toBeEnabled();
});

test('the game master reveals and hides a polygon of fog', async () => {
  const db = admin();
  const saved = async () => {
    const { data } = await db.from('maps').select('fog_revealed_cells').eq('id', BRIGHT_MAP).single();
    return (data!.fog_revealed_cells as [number, number][]).map(([c, r]) => `${c},${r}`);
  };
  await db.from('maps').update({ fog_enabled: true, fog_revealed_cells: [] }).eq('id', BRIGHT_MAP);
  await Promise.all([dm.goto(map(BRIGHT_MAP)), player.goto(map(BRIGHT_MAP))]);
  const click = async (col: number, row: number) => dm.mouse.click(...(await square(dm, 'Patio claro', col, row)));

  await dm.getByRole('button', { name: 'Fog', exact: true }).click();
  await dm.getByRole('button', { name: 'Polygon' }).click();
  await dm.getByRole('button', { name: 'Reveal area' }).click();

  // A triangle, closed on its first corner. Esc drops a shape in progress and keeps the tool.
  await click(15, 2);
  await expect(dm.getByTestId('fog-polygon')).toBeVisible();
  await dm.keyboard.press('Escape');
  await expect(dm.getByTestId('fog-polygon')).toHaveCount(0);
  await click(2, 2);
  await click(8, 2);
  await click(2, 8);
  await expect(dm.getByText('Click the first corner or press Enter to reveal', { exact: false })).toBeVisible();
  await click(2, 2);
  await expect(dm.getByTestId('fog-polygon')).toHaveCount(0);
  await expect.poll(saved).toContain('3,3');
  const cells = await saved();
  expect(cells).not.toContain('7,7');
  expect(cells).not.toContain('15,2');

  // The same tool hides, here finished with Enter.
  await dm.getByRole('button', { name: 'Fog', exact: true }).click();
  await dm.getByRole('button', { name: 'Hide area' }).click();
  await click(1, 1);
  await click(5, 1);
  await click(5, 5);
  await click(1, 5);
  await dm.keyboard.press('Enter');
  await expect.poll(saved).not.toContain('3,3');
  expect(await saved()).toContain('6,2');

  await dm.getByRole('button', { name: 'Fog', exact: true }).click();
  await dm.getByRole('button', { name: 'Undo fog change' }).click();
  await expect.poll(saved).toContain('3,3');

  await db.from('maps').update({ fog_enabled: false, fog_revealed_cells: [] }).eq('id', BRIGHT_MAP);
});

test('drawings reach the whole table, and each player erases only their own', async () => {
  const live = [subscribed(dm, `map-drawings-${BRIGHT_MAP}`), subscribed(player, `map-drawings-${BRIGHT_MAP}`)];
  await Promise.all([dm.goto(map(BRIGHT_MAP)), player.goto(map(BRIGHT_MAP))]);
  await Promise.all(live);
  const menu = (page: Page) => page.getByRole('button', { name: 'Draw', exact: true }).click();
  const drag = async (page: Page, from: [number, number], to: [number, number]) => {
    await page.mouse.move(...(await square(page, 'Patio claro', ...from)));
    await page.mouse.down();
    await page.mouse.move(...(await square(page, 'Patio claro', ...to)), { steps: 8 });
    await page.mouse.up();
  };
  const strokes = (page: Page) => page.getByTestId('map-drawing');

  await menu(dm);
  await dm.getByRole('button', { name: 'Pen', exact: true }).click();
  await drag(dm, [12, 2], [17, 2]);
  await expect(strokes(player)).toHaveCount(1);

  // A private stroke stays on the game master's screen.
  await menu(dm);
  await dm.getByRole('switch', { name: 'Only I see it' }).click();
  await dm.keyboard.press('Escape');
  await drag(dm, [12, 4], [17, 4]);
  await expect(strokes(dm)).toHaveCount(2);

  await menu(player);
  await player.getByRole('button', { name: 'Pen', exact: true }).click();
  await drag(player, [12, 10], [17, 10]);
  await expect(strokes(dm)).toHaveCount(3);
  await expect(strokes(player)).toHaveCount(2);

  // The eraser of the player crosses both strokes and takes only their own.
  await menu(player);
  await player.getByRole('button', { name: 'Eraser' }).click();
  await drag(player, [14, 1], [14, 12]);
  await expect(strokes(dm)).toHaveCount(2);
  await expect(strokes(player)).toHaveCount(1);

  // The strokes are saved, and what the player loads never had the private one.
  await player.reload();
  await expect(strokes(player)).toHaveCount(1);

  await menu(dm);
  await dm.getByRole('button', { name: 'Clear all' }).click();
  await dm.getByRole('button', { name: 'Erase', exact: true }).click();
  await expect(strokes(dm)).toHaveCount(0);
  await expect(strokes(player)).toHaveCount(0);
});

test('a player pauses the game for everyone without being named, and the game master resumes', async () => {
  const live = [subscribed(dm, `campaign-safety-${CAMPAIGN}`), subscribed(player, `campaign-safety-${CAMPAIGN}`)];
  await Promise.all([dm.goto(map(BRIGHT_MAP)), player.goto(`/campaigns/${CAMPAIGN}/characters/${WIZARD}`)]);
  await Promise.all(live);
  const notice = (page: Page) => page.getByRole('dialog', { name: 'The game is paused' });

  await player.getByRole('button', { name: 'Pause game' }).click();
  await player.getByRole('button', { name: 'Pause for everyone' }).click();
  await expect(notice(dm)).toBeVisible();
  await expect(notice(player)).toBeVisible();
  await expect(notice(dm)).not.toContainText(PLAYER.name);
  await expect(notice(player).getByRole('button', { name: 'Resume the game' })).toHaveCount(0);

  // The game master goes back to change the scene; the game is still paused, also for who opens the page now.
  await dm.keyboard.press('Escape');
  await expect(notice(dm)).toHaveCount(0);
  await expect(dm.getByRole('button', { name: 'Game paused' })).toBeVisible();
  await player.reload();
  await expect(notice(player)).toBeVisible();

  await dm.getByRole('button', { name: 'Game paused' }).click();
  await dm.getByRole('button', { name: 'Resume the game' }).click();
  await expect(notice(player)).toHaveCount(0);
  await expect(player.getByRole('button', { name: 'Pause game' })).toBeVisible();
});

test('the lines and veils of the game master reach the players', async () => {
  const live = subscribed(player, `campaign-safety-${CAMPAIGN}`);
  const url = `/campaigns/${CAMPAIGN}/safety`;
  await Promise.all([dm.goto(url), player.goto(url)]);
  await live;
  await expect(player.getByRole('button', { name: 'Edit lines and veils' })).toHaveCount(0);
  await dm.getByRole('button', { name: 'Edit lines and veils' }).click();
  await dm.getByLabel('Lines').fill('- Harm to animals\n\nSpiders');
  await dm.getByLabel('Veils').fill('Torture');
  await dm.getByRole('button', { name: 'Save' }).click();
  await expect(player.getByRole('list', { name: 'Lines' }).getByRole('listitem')).toHaveText(['Harm to animals', 'Spiders']);
  await expect(player.getByRole('list', { name: 'Veils' }).getByRole('listitem')).toHaveText(['Torture']);
});

test('the music follows the map and the fight, in step on both screens', async () => {
  const db = admin();
  await db.from('soundtrack_tracks').delete().eq('campaign_id', CAMPAIGN);
  await db.from('soundtrack_state').delete().eq('campaign_id', CAMPAIGN);
  await db.from('encounters').delete().eq('campaign_id', CAMPAIGN);
  await db.from('maps').update({ sound_theme: null }).eq('campaign_id', CAMPAIGN);
  await db.from('campaigns').update({ active_map_id: null }).eq('id', CAMPAIGN);
  const live = subscribed(player, `soundtrack-${CAMPAIGN}`);
  await Promise.all([dm.goto(map(BRIGHT_MAP)), player.goto(map(BRIGHT_MAP))]);
  await live;
  const button = (page: Page) => page.getByRole('button', { name: /^Music/ });
  const sound = (page: Page) =>
    page.getByTestId('soundtrack-audio').evaluate((a: HTMLAudioElement) => ({ paused: a.paused, time: a.currentTime, duration: a.duration, volume: a.volume, muted: a.muted }));

  // Two tracks for the dungeon theme: exploration and combat. Their lengths tell them apart.
  await button(dm).click();
  const panel = dm.getByRole('region', { name: 'Music' });
  const files = panel.getByLabel('Files', { exact: false });
  await panel.getByLabel('Theme').selectOption('dungeon');
  await files.setInputFiles({ name: 'deep_halls.wav', mimeType: 'audio/wav', buffer: wav(40) });
  await expect(panel.getByRole('button', { name: 'Play deep halls' })).toBeVisible();
  await panel.getByLabel('Moment').selectOption('combat');
  await files.setInputFiles({ name: 'drums.wav', mimeType: 'audio/wav', buffer: wav(30, 440) });
  await expect(panel.getByRole('button', { name: 'Play drums' })).toBeVisible();
  await files.setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('x') });
  await expect(panel.getByText('notes.txt: not an MP3', { exact: false })).toBeVisible();
  await dm.keyboard.press('Escape');
  await expect(panel).toBeHidden();

  // The theme of the active map starts by itself. The player has not clicked yet, so the browser waits for it.
  await dm.getByText('Map settings', { exact: true }).click();
  await dm.getByLabel('Music theme').selectOption('dungeon');
  await dm.getByRole('button', { name: 'Make this the active map' }).click();
  await expect(button(dm)).toHaveText('Music playing');
  await expect(button(player)).toHaveText(/Music (click to hear|playing)/);
  await player.getByRole('heading', { level: 1 }).click();
  await expect(button(player)).toHaveText('Music playing');
  await expect.poll(async () => (await sound(player)).duration).toBeCloseTo(40, 0);
  await expect.poll(async () => Math.abs((await sound(player)).time - (await sound(dm)).time)).toBeLessThan(1.5);

  // The player sees no title, and their own volume is only theirs.
  await button(player).click();
  const mine = player.getByRole('region', { name: 'Music' });
  await expect(mine.getByText('The game master is playing music.')).toBeVisible();
  await expect(player.getByText('deep halls')).toHaveCount(0);
  await mine.getByLabel('Music volume').fill('50');
  await expect.poll(async () => (await sound(player)).volume).toBeCloseTo(0.35, 2);
  expect((await sound(dm)).volume).toBeCloseTo(0.7, 2);
  await player.keyboard.press('Escape');

  // Setting the fight up changes nothing; round 1 brings the drums, and the end of the fight the halls.
  await dm.getByRole('button', { name: 'Set up combat' }).click();
  await dm.getByRole('button', { name: 'Roll all' }).click();
  await expect(dm.getByText('Everyone has initiative', { exact: false })).toBeVisible();
  expect((await sound(player)).duration).toBeCloseTo(40, 0);
  await dm.getByRole('button', { name: 'Start round 1' }).click();
  await expect.poll(async () => (await sound(player)).duration).toBeCloseTo(30, 0);
  await expect.poll(async () => (await sound(player)).paused).toBe(false);
  // Moving to another page of the campaign does not cut the music.
  const before = (await sound(player)).time;
  await player.getByRole('link', { name: '← Campaign' }).click();
  await expect(player).toHaveURL(new RegExp(`${CAMPAIGN}$`));
  await expect(button(player)).toHaveText('Music playing');
  expect((await sound(player)).time).toBeGreaterThan(before);
  await db.from('encounters').update({ status: 'ended', ended_at: new Date().toISOString() }).eq('campaign_id', CAMPAIGN);
  await expect.poll(async () => (await sound(player)).duration).toBeCloseTo(40, 0);

  // Pause and stop reach the table.
  await button(dm).click();
  await panel.getByRole('button', { name: 'Pause' }).click();
  await expect(button(player)).toHaveText('Music paused');
  await expect.poll(async () => (await sound(player)).paused).toBe(true);
  await panel.getByRole('button', { name: 'Resume' }).click();
  await expect(button(player)).toHaveText('Music playing');
  await panel.getByRole('button', { name: 'Stop' }).click();
  await expect(button(player)).toHaveText('Music off');

  // Without tracks of its own, the campaign gets the music that comes with the site.
  await db.from('soundtrack_tracks').delete().eq('campaign_id', CAMPAIGN);
  await panel.getByRole('button', { name: 'Play Home Town' }).click();
  await expect(button(player)).toHaveText('Music playing');
  await expect(player.getByTestId('soundtrack-audio')).toHaveAttribute('src', '/soundtrack/village-1.mp3');
  await expect.poll(async () => (await sound(player)).time).toBeGreaterThan(0);

  await db.from('soundtrack_state').delete().eq('campaign_id', CAMPAIGN);
  await db.from('maps').update({ sound_theme: null }).eq('campaign_id', CAMPAIGN);
  await db.from('campaigns').update({ active_map_id: null }).eq('id', CAMPAIGN);
});

test('a hit and a failed save are heard by the table over the music, a miss and a secret roll by nobody', async () => {
  const db = admin();
  await db.from('encounters').delete().eq('campaign_id', CAMPAIGN);
  const { data: fight } = await db.from('encounters').insert({ campaign_id: CAMPAIGN, map_id: BRIGHT_MAP, created_by: DM.id }).select('id').single();
  const attack = async (over: Record<string, unknown>) => {
    const { data, error } = await db
      .from('combat_attacks')
      .insert({
        campaign_id: CAMPAIGN,
        encounter_id: fight!.id,
        attacker_user_id: DM.id,
        attacker_label: 'Goblin',
        target_label: 'Mira',
        label: 'Attack',
        range_kind: 'melee',
        mode: 'normal',
        auto_mode: 'normal',
        attack_total: 15,
        natural_roll: 11,
        ...over,
      })
      .select('id')
      .single();
    expect(error).toBeNull();
    return data!.id as string;
  };
  const dealing = (type: string) => [{ type, total: 5 }];
  const save = { kind: 'save', attack_total: null, natural_roll: null, hit: null, save_ability: 'dex', save_dc: 13 };

  const heard: Record<string, string[]> = { dm: [], player: [] };
  for (const [who, page] of [['dm', dm], ['player', player]] as const) {
    page.on('request', (r) => {
      const sound = /\/sounds\/([a-z]+)-\d+\.mp3$/.exec(r.url())?.[1];
      if (sound) heard[who].push(sound);
    });
  }
  const live = Promise.all([dm, player].map((page) => subscribed(page, `attack-sounds-${CAMPAIGN}`)));
  await Promise.all([dm.goto(map(BRIGHT_MAP)), player.goto(map(BRIGHT_MAP))]);
  await live;
  for (const page of [dm, player]) await page.getByRole('heading', { level: 1 }).click();

  // The last one is heard: when it arrives, the ones before it were already judged.
  await attack({ hit: false, damage: dealing('piercing') });
  const secret = await attack({ hit: true, visibility: 'gm', damage: dealing('necrotic') });
  const fireball = await attack({ ...save, label: 'Fireball', damage: dealing('fire') });
  await attack({ hit: true, damage: dealing('slashing') });
  for (const who of ['dm', 'player']) await expect.poll(() => heard[who]).toEqual(['slash']);

  await db.from('combat_attacks').update({ visibility: 'public' }).eq('id', secret);
  await db.from('combat_attacks').update({ save_success: false, save_natural: 4 }).eq('id', fireball);
  for (const who of ['dm', 'player']) await expect.poll(() => heard[who]).toEqual(['slash', 'fire']);

  // The music goes on under the sounds, and starts over when it ends.
  const { data: track } = await db.from('soundtrack_tracks').select('id').eq('audio_path', 'builtin/desert-combat-1.mp3').single();
  await db.from('soundtrack_state').upsert({ campaign_id: CAMPAIGN, track_id: track!.id, playing: true, position_s: 33, started_at: new Date().toISOString() });
  const music = (page: Page) => page.getByTestId('soundtrack-audio').evaluate((a: HTMLAudioElement) => ({ paused: a.paused, time: a.currentTime }));
  for (const page of [dm, player]) await expect.poll(async () => (await music(page)).time).toBeGreaterThan(33);
  for (const page of [dm, player]) {
    await page.getByTestId('soundtrack-audio').evaluate((a: HTMLAudioElement) => {
      a.dataset.pauses = '0';
      a.addEventListener('pause', () => (a.dataset.pauses = String(Number(a.dataset.pauses) + 1)));
    });
  }
  await attack({ hit: true, damage: dealing('lightning') });
  for (const who of ['dm', 'player']) await expect.poll(() => heard[who]).toEqual(['slash', 'fire', 'lightning']);
  for (const page of [dm, player]) {
    await expect.poll(async () => (await music(page)).time).toBeLessThan(30);
    expect((await music(page)).paused).toBe(false);
    await expect(page.getByTestId('soundtrack-audio')).toHaveAttribute('data-pauses', '0');
  }
  await db.from('soundtrack_state').delete().eq('campaign_id', CAMPAIGN);

  // Someone who turned the sounds off hears nothing, and the rest of the table still does.
  await player.getByRole('button', { name: /^Music/ }).click();
  await player.getByRole('region', { name: 'Music' }).getByLabel('Attack and spell sounds').fill('0');
  await attack({ hit: true, damage: dealing('cold') });
  await expect.poll(() => heard.dm).toEqual(['slash', 'fire', 'lightning', 'cold']);
  expect(heard.player).toEqual(['slash', 'fire', 'lightning']);
  await db.from('encounters').delete().eq('campaign_id', CAMPAIGN);
});

test('the 3D dice fall before the result shows, and a secret roll only for the game master', async ({ browser, baseURL }) => {
  const motion = { reducedMotion: 'no-preference' } as const;
  const gm = await (await signedIn(browser, DM.email, baseURL!, motion)).newPage();
  const seat = await (await signedIn(browser, PLAYER.email, baseURL!, motion)).newPage();
  await Promise.all([gm.goto(map(BRIGHT_MAP)), seat.goto(map(BRIGHT_MAP))]);
  await expect(gm.getByText('Live').first()).toBeVisible();
  await expect(seat.getByText('Live').first()).toBeVisible();
  const caption = (page: Page) => page.getByTestId('dice-3d').getByRole('listitem', { includeHidden: true });
  const log = (page: Page) => page.getByRole('listitem').filter({ hasText: '2d20kh1+7' });
  const roll = async (text: string) => {
    await gm.getByLabel('Chat message').fill(text);
    await gm.getByLabel('Chat message').press('Enter');
  };

  await roll('/r 2d20kh1+7 # Longsword');
  await expect(gm.getByText('Rolling...')).toBeVisible();
  // The captions go away by themselves: both are read as soon as they come.
  const [mine, theirs] = await Promise.all([caption(gm).textContent(), caption(seat).textContent()]);
  expect(mine).toMatch(/^\d+mestreLongsword$/);
  expect(theirs).toBe(mine);
  const total = parseInt(mine!, 10);
  await expect(log(gm).last()).toContainText(`${total}2d20kh1+7`);
  await expect(log(seat).last()).toContainText(`${total}2d20kh1+7`);
  await expect(caption(gm)).toHaveCount(0);

  await roll('/gr 1d20 # Hidden');
  expect(await caption(gm).textContent()).toContain('Hidden');
  await expect(seat.getByText('Hidden')).toHaveCount(0);

  // Turned off, the result is there at once and no dice are drawn.
  await gm.getByRole('button', { name: 'Dice', exact: true }).click();
  await gm.getByRole('switch', { name: '3D dice on this device' }).click();
  await expect(gm.getByTestId('dice-3d')).toHaveCount(0);

  await gm.context().close();
  await seat.context().close();
});
