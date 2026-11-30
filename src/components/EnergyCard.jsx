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
export default function EnergyCard({ e, onLogCrash, recovery, steps = null, allowance = null, now = new Date() }) {
  if (!e.ready) {
    return (
      <section className="card energy">
        <div className="card-head"><h3>Today’s energy</h3></div>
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
          <h3 id="energy-h">Today’s energy</h3>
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
  const showUsual = Math.abs(usual - e.budget) / max > 0.12 && Math.abs(usual - e.crashLine) / max > 0.12;
  const stMax = Math.max(steps || 0, allowance || 0, 1) * 1.15;
  const stepsOver = allowance != null && steps != null && steps > allowance;
  const stepsNear = allowance != null && steps != null && !stepsOver && steps >= allowance * 0.85;
  const pct = (v) => `${Math.min(100, (v / max) * 100)}%`;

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
        <h3 id="energy-h">Today’s energy</h3>
        <span className={`t-pill ${e.status === 'green' ? 'good' : e.status === 'amber' ? 'warn' : 'bad'}`}>{STATUS[e.status]}</span>
      </div>

      {steps != null && (
        <div className="en-block">
          <div className="en-block-h">
            <span>Steps today</span>
            {allowance ? <span className={`t-pill ${stepsOver ? 'bad' : stepsNear ? 'warn' : 'good'}`}>{stepsOver ? 'Over allowance' : stepsNear ? 'Nearly there' : 'Within allowance'}</span> : null}
          </div>
          <div className="en-block-big">{fmt(steps)}<span className="unit"> steps</span></div>
          {allowance ? (
            <>
              <div className="st-track" role="img" aria-label={`${fmt(steps)} steps of a ${fmt(allowance)} step allowance`}>
                <div className={`st-fill ${stepsOver ? 'over' : ''}`} style={{ width: `${Math.min(100, (steps / stMax) * 100)}%` }} />
                <div className="st-tick" style={{ left: `${(allowance / stMax) * 100}%` }} />
              </div>
              <div className="en-block-cap">
                {stepsOver ? `${fmt(steps - allowance)} over today’s step allowance of about ${fmt(allowance)}` : `${fmt(allowance - steps)} left of today’s step allowance of about ${fmt(allowance)}`}
              </div>
            </>
          ) : <div className="en-block-cap">A step allowance appears once Progress has learned your safe step level.</div>}
        </div>
      )}

      <div className="en-block">
        <div className="en-block-h"><span>Whole day: steps, heart rate and stress</span></div>
        <div className="en-block-big">{e.status === 'red' ? 'Rest for the rest of the day' : e.used > e.budget ? 'Over today’s budget' : show(left)}</div>
        {e.status !== 'red' && e.used <= e.budget && <div className="en-block-cap">{unitWord} left in today’s budget</div>}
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
          <div><b>{show(e.budget)}</b><span>Today’s budget</span></div>
          {usual > 0 && <div><b>{show(usual)}</b><span>Your usual day</span></div>}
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
        {e.carry > 0 && <>Today’s budget is {show(e.carry)} lower because the last two days were busy. </>}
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
