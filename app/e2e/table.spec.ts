import { expect, test, type Page } from '@playwright/test';
import { BRIGHT_MAP, CAMPAIGN, DARK_MAP, DM, PLAYER, WIZARD } from './ids';
import { signedIn } from './session';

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
  await dm.goto(map(DARK_MAP));
  await dm.getByRole('button', { name: 'Set up combat' }).click();
  await dm.getByRole('button', { name: 'Roll all' }).click();
  await expect(dm.getByText('Everyone has initiative', { exact: false })).toBeVisible();
  await dm.getByRole('button', { name: 'Start round 1' }).click();
  await expect(dm.getByRole('button', { name: 'Next turn' })).toBeVisible();

  await player.goto(map(DARK_MAP));
  // Both characters belong to this player, and their panels follow the initiative that was just rolled.
  const miralda = player.getByRole('region', { name: 'Attack with Miralda' });
  await miralda.getByLabel('Target').first().selectOption({ label: 'Goblin A - 25 ft' });
  await miralda.getByRole('button', { name: 'Cast at 3 targets' }).click();
  await expect(player.getByText('DC 15 DEX save')).toHaveCount(4); // the spell row and one card per goblin
  await expect(player.getByText('Miralda: Fireball damage (fire)')).toHaveCount(1);
});
