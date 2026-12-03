import type { PrintSheet } from '@/lib/print/sheetPrint';
import './print.css';

/** A block of free text, or a ruled box to write in when it is empty. */
function TextBlock({ title, text, lines = true }: { title: string; text: string; lines?: boolean }) {
  const has = text.trim() !== '';
  return (
    <section>
      <h2>{title}</h2>
      {has ? <div className="p-text">{text}</div> : lines ? <div className="p-lines" aria-hidden /> : <div className="p-empty">None</div>}
    </section>
  );
}

function Dot({ proficiency }: { proficiency: 'proficient' | 'expertise' | null | boolean }) {
  const cls = proficiency === 'expertise' ? 'p-dot exp' : proficiency ? 'p-dot on' : 'p-dot';
  const label = proficiency === 'expertise' ? 'Expertise' : proficiency ? 'Proficient' : 'Not proficient';
  return <span className={cls} role="img" aria-label={label} />;
}

/**
 * The sheet laid out as paper: page 1 is the character, page 2 (casters only) is the spellbook.
 * Plain markup and CSS (`print.css`), no client code, so the same component is the on-screen
 * preview and what the browser prints.
 */
export function SheetPaper({ sheet }: { sheet: PrintSheet }) {
  const { combat, spellcasting } = sheet;
  return (
    <>
      <article className="paper" aria-label={`Character sheet of ${sheet.name}`}>
        <header className="p-head">
          <div className="min-w-0">
            <h1>{sheet.name}</h1>
            <div className="p-sub">{sheet.subtitle}</div>
          </div>
          {sheet.alignment && <div className="p-sub">{sheet.alignment}</div>}
        </header>

        <div className="p-grid">
          <div className="p-col">
            <section>
              <h2>Abilities</h2>
              <div className="p-abilities">
                {sheet.abilities.map((a) => (
                  <div key={a.key} className="p-ability">
                    <div className="label">{a.label.slice(0, 3)}</div>
                    <div className="mod">{a.modifier}</div>
                    <div className="score">{a.score}</div>
                  </div>
                ))}
              </div>
            </section>
            <section>
              <h2>Saving throws</h2>
              <ul className="p-list">
                {sheet.saves.map((s) => (
                  <li key={s.label}>
                    <Dot proficiency={s.proficient} />
                    <span className="p-val">{s.bonus}</span>
                    <span className="p-name">{s.label}</span>
                  </li>
                ))}
              </ul>
            </section>
            <section>
              <h2>Skills</h2>
              <ul className="p-list">
                {sheet.skills.map((s) => (
                  <li key={s.label}>
                    <Dot proficiency={s.proficiency} />
                    <span className="p-val">{s.bonus}</span>
                    <span className="p-name">
                      {s.label} <span className="p-tag">{s.ability}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <div className="p-col">
            <section>
              <h2>Combat</h2>
              <div className="p-boxes">
                <div className="p-box">
                  <div className="label">Armor class</div>
                  <div className="big">{combat.armorClass}</div>
                </div>
                <div className="p-box">
                  <div className="label">Initiative</div>
                  <div className="big">{combat.initiative}</div>
                </div>
                <div className="p-box">
                  <div className="label">Speed</div>
                  <div className="big">{combat.speed} ft</div>
                </div>
                <div className="p-box">
                  <div className="label">Hit points</div>
                  <div className="big">{combat.hpMax}</div>
                  <div className="note">maximum</div>
                </div>
                <div className="p-box">
                  <div className="label">Current</div>
                  {combat.hpCurrent === null ? <div className="big"><span className="p-blank" /></div> : <div className="big">{combat.hpCurrent}</div>}
                </div>
                <div className="p-box">
                  <div className="label">Temporary</div>
                  <div className="big"><span className="p-blank" /></div>
                </div>
                <div className="p-box">
                  <div className="label">Hit dice</div>
                  <div className="big">{combat.hitDice || '-'}</div>
                </div>
                <div className="p-box">
                  <div className="label">Proficiency</div>
                  <div className="big">{combat.proficiencyBonus}</div>
                </div>
                <div className="p-box">
                  <div className="label">Passive Perception</div>
                  <div className="big">{combat.passivePerception}</div>
                </div>
                <div className="p-box wide">
                  <div className="label">Death saves</div>
                  <div className="p-slots" style={{ justifyContent: 'center' }}>
                    <span className="p-slot">Successes <span className="p-pip" /><span className="p-pip" /><span className="p-pip" /></span>
                    <span className="p-slot">Failures <span className="p-pip" /><span className="p-pip" /><span className="p-pip" /></span>
                  </div>
                </div>
              </div>
            </section>
            <section>
              <h2>Attacks</h2>
              {sheet.attacks.length === 0 ? (
                <div className="p-lines" aria-hidden />
              ) : (
                <table>
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th className="num">Bonus</th>
                      <th>Damage</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sheet.attacks.map((a, i) => (
                      <tr key={`${a.name}-${i}`}>
                        <td>{a.name}</td>
                        <td className="num">{a.toHit}</td>
                        <td>{a.damage}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
            <section>
              <h2>Equipment</h2>
              {sheet.inventory.length === 0 && sheet.texts.equipment.trim() === '' ? (
                <div className="p-lines" aria-hidden />
              ) : (
                <>
                  {sheet.inventory.length > 0 && (
                    <table>
                      <tbody>
                        {sheet.inventory.map((i, idx) => (
                          <tr key={`${i.name}-${idx}`}>
                            <td className="num" style={{ width: '9mm' }}>{i.quantity}x</td>
                            <td>{i.name}</td>
                            <td className="p-tag">{i.equipped ? 'worn' : ''}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                  {sheet.texts.equipment.trim() !== '' && <div className="p-text" style={{ marginTop: '2mm' }}>{sheet.texts.equipment}</div>}
                </>
              )}
            </section>
          </div>

          <div className="p-col">
            <TextBlock title="Personality traits" text={sheet.texts.personality} />
            <TextBlock title="Ideals" text={sheet.texts.ideals} />
            <TextBlock title="Bonds" text={sheet.texts.bonds} />
            <TextBlock title="Flaws" text={sheet.texts.flaws} />
            <TextBlock title="Proficiencies and languages" text={sheet.texts.proficiencies} />
            <TextBlock title="Features and traits" text={sheet.texts.features} />
          </div>
        </div>
      </article>

      {spellcasting && (
        <article className="paper" aria-label={`Spells of ${sheet.name}`}>
          <header className="p-head">
            <div>
              <h1>{sheet.name}</h1>
              <div className="p-sub">Spellcasting</div>
            </div>
            <div className="p-boxes" style={{ gridTemplateColumns: 'repeat(3, 28mm)' }}>
              <div className="p-box">
                <div className="label">Ability</div>
                <div className="big" style={{ fontSize: '11pt' }}>{spellcasting.abilityLabel}</div>
              </div>
              <div className="p-box">
                <div className="label">Save DC</div>
                <div className="big">{spellcasting.saveDc}</div>
              </div>
              <div className="p-box">
                <div className="label">Attack</div>
                <div className="big">{spellcasting.attackBonus}</div>
              </div>
            </div>
          </header>

          <section style={{ marginBottom: '4mm' }}>
            <h2>Spell slots</h2>
            {spellcasting.slots.length === 0 ? (
              <div className="p-empty">No spell slots yet</div>
            ) : (
              <div className="p-slots">
                {spellcasting.slots.map((s) => (
                  <span key={s.level} className="p-slot">
                    Level {s.level}
                    {Array.from({ length: s.max }, (_, i) => (
                      <span key={i} className={i < s.used ? 'p-pip used' : 'p-pip'} />
                    ))}
                  </span>
                ))}
              </div>
            )}
          </section>

          <div className="p-spell-cols">
            <section>
              <h2>Cantrips</h2>
              {spellcasting.cantrips.length === 0 ? (
                <div className="p-empty">None</div>
              ) : (
                <ul className="p-list">
                  {spellcasting.cantrips.map((n) => (
                    <li key={n}>
                      <span className="p-name">{n}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            {spellcasting.byLevel.map((group) => (
              <section key={group.level}>
                <h2>Level {group.level}</h2>
                <ul className="p-list">
                  {group.spells.map((s) => (
                    <li key={s.name}>
                      <Dot proficiency={s.prepared} />
                      <span className="p-name">{s.name}</span>
                      {s.tags && <span className="p-tag">{s.tags}</span>}
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
          <div className="p-tag" style={{ marginTop: '3mm' }}>Filled dot: prepared. C: concentration. R: ritual.</div>
        </article>
      )}
    </>
  );
}
