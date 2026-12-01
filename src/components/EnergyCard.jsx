const STATUS = {
  green: 'Within budget',
  amber: 'Near your limit',
  red: 'Crash-risk zone',
};

const fmt = (n) => Math.round(n).toLocaleString('en-GB');
const hhmm = (h) => `${String(h).padStart(2, '0')}:00`;

// Today's energy in plain terms: what you have, what you've used, and a rough pace for the rest of the day.
// e = energyBudget(...) — worked out once in Today so the sleep card shows the same numbers.
// Units are turned into "steps' worth" using today's step budget, so this card and the Steps tile agree.
const fmtHM = (min) => (min == null ? '–' : min >= 60 ? `${Math.floor(min / 60)}h ${String(Math.round(min % 60)).padStart(2, '0')}m` : `${Math.round(min)}m`);

// Screens aren't counted in the budget, but they're part of the day's load, so they sit here rather than on their own card.
function Screens({ sc }) {
  if (!sc || sc.total == null) return null;
  const pct = sc.budget ? Math.min(100, (sc.total / sc.budget) * 100) : null;
  const over = sc.budget != null && sc.total > sc.budget;
  return (
    <div className="en-screens">
      <div className="en-parts-h">Screens today</div>
      <div className="en-scr-row">
        <b>{fmtHM(sc.total * 60)}</b>
        {sc.budget ? <span className="muted small">of about {fmtHM(sc.budget * 60)}</span> : null}
      </div>
      {pct != null && <div className="st-track"><div className={`st-fill ${over ? 'over' : ''}`} style={{ width: `${pct}%` }} /></div>}
      <div className="ps-legend">
        <span><i className="sw-l" />Laptop / work {fmtHM(sc.laptop != null ? sc.laptop * 60 : null)}{sc.laptopOpen != null && <b className="live"> · on now {fmtHM(sc.laptopOpen)}</b>}</span>
        <span><i className="sw-p" />Phone {fmtHM(sc.phone != null ? sc.phone * 60 : null)}</span>
      </div>
    </div>
  );
}

export default function EnergyCard({ e, onLogCrash, recovery, steps = null, screens = null, now = new Date() }) {
  if (!e.ready) {
    return (
      <section className="card energy">
        <div className="card-head"><h3>Today’s budget</h3></div>
        <p className="muted small">
          Your energy budget appears once Progress has about a week of Watch data
          {e.daysNeeded ? ` — roughly ${e.daysNeeded} more day${e.daysNeeded === 1 ? '' : 's'}` : ''}.
          Used so far today: {Math.round(e.today.total)} units.
        </p>
      </section>
    );
  }

  const k = e.stepsPerUnit;                                    // steps' worth per energy unit, or null
  const show = (units) => (k ? fmt(Math.round((units * k) / 100) * 100) : fmt(units));
  const unitWord = k ? 'steps’ worth' : 'energy units';

  // A rest day: carried-over load used up the normal budget before you started. What's left is an essentials
  // allowance (eating, washing, the basics), learned from your quietest days, so breakfast never reads as "over".
  // The other half of the story is the carried-over load clearing, so rest shows up as progress.
  if (e.restDay) {
    const phase = recovery?.active ? recovery.phases?.find((p) => p.id === recovery.phase)?.text : null;
    const left = e.essentials - e.used;
    const past = left < 0;
    const max = Math.max(e.crashLine, e.used, e.essentials, 1) * 1.12;
    const pct = (v) => `${Math.min(100, (v / max) * 100)}%`;
    const clearedPct = e.carry > 0 ? Math.min(100, (e.cleared / e.carry) * 100) : 0;
    return (
      <section className={`card energy energy-${e.status === 'red' ? 'red' : 'amber'}`} aria-labelledby="energy-h">
        <div className="card-head">
          <h3 id="energy-h">Today’s budget</h3>
          <span className="t-pill warn">Rest day</span>
        </div>
        <div className="en-hero">
          <div className="en-big">{e.status === 'red' ? 'Rest for the rest of the day' : past ? 'A little past the essentials' : 'Essentials only'}</div>
          <div className="en-cap">
            {e.status === 'red' ? 'You’re at your crash line, so rest is the priority.'
              : e.atCrashLine ? 'The last two days took you close to your crash line. Keep to the basics and let it clear.'
              : past ? 'That’s fine for one day. Rest where you can and it still clears.'
              : `${show(left)} ${unitWord} left for eating, washing and the basics. Doing those isn’t going over.`}
          </div>
        </div>

        <div className="en-track" role="img" aria-label={`Used ${show(e.used)} of a ${show(e.essentials)} ${unitWord} essentials allowance; crash line ${show(e.crashLine)}`}>
          <div className="en-zone amber" style={{ left: pct(e.amberLine), width: `calc(${pct(e.crashLine)} - ${pct(e.amberLine)})` }} />
          <div className="en-zone red" style={{ left: pct(e.crashLine) }} />
          <div className="en-fill" style={{ width: pct(e.used) }}>
            <div className="en-fill-stress" style={{ width: e.used ? `${(e.stress / e.used) * 100}%` : 0 }} />
          </div>
          <div className="en-mark budget" style={{ left: pct(e.essentials) }}><span>Essentials</span></div>
          <div className="en-mark crash" style={{ left: pct(e.crashLine) }}><span>Crash</span></div>
        </div>

        <div className="en-labels">
          <div><b>{show(e.used)}</b><span>Used so far</span></div>
          <div><b>{show(e.essentials)}</b><span>Essentials</span></div>
          <div className="en-crash"><b>{show(e.crashLine)}</b><span>Crash line</span></div>
        </div>

        {e.carry > 0 && (
          <div className="en-block en-payback">
            <div className="en-block-h"><span>Paying back the last two days</span></div>
            <div className="st-track" role="img" aria-label={`About ${show(e.cleared)} of ${show(e.carry)} carried over clears by tomorrow`}>
              <div className="st-fill" style={{ width: `${clearedPct}%` }} />
            </div>
            <div className="en-block-cap">
              {show(e.carry)} carried over into today. {past ? 'Resting from here' : 'Keep to the essentials and'} about {show(e.cleared)} of it clears by tomorrow.
            </div>
          </div>
        )}

        <Screens sc={screens} />

        <div className="en-guide">
          <span className="en-guide-k">Today</span>
          <p>{phase || 'Keep to the essentials: short, seated tasks with a rest in between, and keep screens, conversation and decisions light.'}</p>
        </div>
        <p className="muted small en-foot">
          The essentials allowance is learned from your quietest days. {recovery?.active && <>You’re in a crash, so recovery comes first. </>}
          {e.rest > 0 && <>Your nap counts as rest. </>}
          {e.learned
            ? `The crash line is learned from your last ${e.crashesLogged} crashes.`
            : <>The crash line is an estimate until you’ve flagged {2 - e.crashesLogged} more crash{2 - e.crashesLogged === 1 ? '' : 'es'}. <button className="link-btn" onClick={onLogCrash}>Flag a crash</button></>}
        </p>
      </section>
    );
  }


  const left = e.budget - e.used;
  const usual = k && e.usualDay ? e.usualDay : e.usualDay || 0;      // your usual day's load, same units
  const max = Math.max(e.crashLine, e.used, e.budget, usual, 1) * 1.12;
  // Labels: "Budget" hangs left of its mark, "Crash" right of its mark, "Usual day" is centred — so the usual
  // label needs more clearance on the crash line's right-hand side, or the two print on top of each other.
  const clear = (x, y, gap) => Math.abs(x - y) / max > gap;
  const showUsual = clear(usual, e.budget, 0.14) && (usual < e.crashLine ? clear(usual, e.crashLine, 0.14) : clear(usual, e.crashLine, 0.26));
  const pct = (v) => `${Math.min(100, (v / max) * 100)}%`;
  // Every day carries some load from the two before; only the part above that is "because you were busy".
  const usualCarry = e.normal && usual ? e.normal - usual : 0;
  const extraCarry = usual > 0 && Math.abs(e.carry - usualCarry) >= usual * 0.05 ? e.carry - usualCarry : 0;

  // Rough pace: an even spread from 07:00 to 21:00, the same rule as the Steps tile.
  const h = now.getHours() + now.getMinutes() / 60;
  const marks = [10, 12, 15, 18].filter((hr) => hr > h + 0.5).slice(0, 3)
    .map((hr) => ({ hr, units: e.budget * ((hr - 7) / 14) }));
  let paceLine = null;
  if (e.byNow != null) {
    const gap = e.byNow - e.used;
    paceLine = e.status === 'red' ? 'You’re past your crash line. Rest for the rest of the day where you can.'
      : e.used > e.budget ? 'You’re over today’s budget. Rest where you can.'
      : gap > e.budget * 0.15 ? `Well under an even pace, so you have room. Spread it out rather than saving it all for later.`
      : gap >= -e.budget * 0.1 ? 'Right on an even pace. Keep resting between things.'
      : 'Ahead of an even pace. A rest now will help.';
  }

  const headline = e.status === 'red' ? 'Rest for the rest of the day'
    : e.used > e.budget ? 'Over today’s budget'
    : `${show(left)}`;

  return (
    <section className={`card energy energy-${e.status}`} aria-labelledby="energy-h">
      <div className="card-head">
        <h3 id="energy-h">Today’s budget</h3>
        <span className={`t-pill ${e.status === 'green' ? 'good' : e.status === 'amber' ? 'warn' : 'bad'}`}>{STATUS[e.status]}</span>
      </div>

      <div className="en-block">
        <div className="en-block-cap en-lead">Everything that uses energy — steps, heart rate and stress — on one scale, against your budget, your usual day and your crash line.</div>
        {e.status !== 'red' && e.used > e.budget && <div className="en-block-cap">{show(e.used - e.budget)} {unitWord} over, {show(e.crashLine - e.used > 0 ? e.crashLine - e.used : 0)} before your crash line</div>}

        <div className="en-track" role="img" aria-label={`Used ${show(e.used)} of a ${show(e.budget)} ${unitWord} budget; usual day ${show(usual)}; crash line ${show(e.crashLine)}`}>
          <div className="en-zone amber" style={{ left: pct(e.amberLine), width: `calc(${pct(e.crashLine)} - ${pct(e.amberLine)})` }} />
          <div className="en-zone red" style={{ left: pct(e.crashLine) }} />
          <div className="en-fill" style={{ width: pct(e.used) }}>
            <div className="en-fill-stress" style={{ width: e.used ? `${(e.stress / e.used) * 100}%` : 0 }} />
          </div>
          {e.byNow != null && <div className="en-now" style={{ left: pct(e.byNow) }} />}
          {usual > 0 && <div className="en-mark usual" style={{ left: pct(usual) }}>{showUsual && <span>Usual day</span>}</div>}
          <div className="en-mark budget" style={{ left: pct(e.budget) }}><span>Budget</span></div>
          <div className="en-mark crash" style={{ left: pct(e.crashLine) }}><span>Crash</span></div>
        </div>

        <div className="en-labels">
          <div><b>{show(e.used)}</b><span>Used so far</span></div>
          <div><b>{show(e.budget)}</b><span>Budget</span></div>
          {usual > 0 && <div><b>{show(usual)}</b><span>Usual day</span></div>}
          <div className="en-crash"><b>{show(e.crashLine)}</b><span>Crash line</span></div>
        </div>
      </div>

      <div className="en-parts" aria-label="What today’s number is made of">
        <div className="en-parts-h">What’s in “used so far”</div>
        <div className="en-part">
          <i className="sw phys" />
          <span>Movement<small>{steps != null ? `your ${fmt(steps)} steps plus other activity` : 'steps and other activity'}</small></span>
          <b>{show(e.physical)}</b>
        </div>
        {e.hrStress > 0 && (
          <div className="en-part">
            <i className="sw stress" />
            <span>Heart rate above your ceiling<small>{e.hrMin} min today</small></span>
            <b>{show(e.hrStress)}</b>
          </div>
        )}
        {e.checkinStress > 0 && (
          <div className="en-part">
            <i className="sw stress" />
            <span>Stress and mental effort<small>from today’s check-in</small></span>
            <b>{show(e.checkinStress)}</b>
          </div>
        )}
        {e.rest > 0 && (
          <div className="en-part">
            <i className="sw rest" />
            <span>Rest from napping<small>taken off</small></span>
            <b>−{show(e.rest)}</b>
          </div>
        )}
      </div>

      <Screens sc={screens} />

      {(paceLine || marks.length > 0) && (
        <div className="en-guide">
          <span className="en-guide-k">A pace for the day</span>
          {paceLine && <p>{paceLine}</p>}
          {marks.length > 0 && (
            <div className="en-chips" aria-label="Rough guide to how much to have used by each time">
              {marks.map((m) => <span key={m.hr}><small>by {hhmm(m.hr)}</small><b>{show(m.units)}</b></span>)}
            </div>
          )}
        </div>
      )}

      <p className="muted small en-foot">
        {k ? 'Steps’ worth is a way to put everything on one scale, so it will be higher than your step count when stress or other activity has been counted too. ' : ''}
        {extraCarry > 0 && <>Today’s budget is about {show(extraCarry)} below your usual day because the last two days were busier than usual. </>}
        {extraCarry < 0 && e.budget > usual && <>The last two days were lighter than usual, so there’s a little more room today. </>}
        {e.potential < 1 && e.factor >= e.potential && <>It’s also lower after a short night{e.napLift > 0 ? ' (your nap won some back)' : ''}. </>}
        {e.factor < 1 && e.factor < e.potential && <>It’s set lower because of today’s status. </>}
        {e.rest > 0 && <>Your nap counts as rest, taking {show(e.rest)} off what you’ve used. </>}
        {e.learned
          ? `The crash line is learned from your last ${e.crashesLogged} crashes.`
          : <>The crash line is an estimate until you’ve flagged {2 - e.crashesLogged} more crash{2 - e.crashesLogged === 1 ? '' : 'es'}. <button className="link-btn" onClick={onLogCrash}>Flag a crash</button></>}
      </p>
    </section>
  );
}
