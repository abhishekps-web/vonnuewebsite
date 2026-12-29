/* The forest guide: a small light in the corner of every page that opens a full-screen place to ask about Vonnue.
   The idea follows emotion-agency.com's assistant (a corner button, a living orb, one question box, a few ready
   questions); the look and every word are this site's own.

   Answers come from the copy already published on this site, matched to the question here in the browser. Nothing
   is sent anywhere. To put a real model behind it, set window.VONNUE_GUIDE_ENDPOINT to a URL on your own server
   that takes POST { question } and returns { answer }; the local answers then become the fallback. */
(() => {
  const ROOT = new URL('.', document.currentScript.src).href;          // the site root, from any page
  const SITE = 'https://vonnue.com';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ── what the guide knows: Vonnue's own published words ── */
  const KNOW = [
    { k: ['hello', 'hi', 'hey', 'namaste', 'morning', 'evening'],
      a: 'Hello. I can tell you what Vonnue does, how it works, who it has worked with and where to find the team. What are you working on?',
      v: 'hello',
      s: 'Hey, good to meet you! I can tell you what Vonnue does, how we work, who we’ve worked with, or where to find the team. So, what are you working on?' },
    { p: ['what do you do', 'what does vonnue do', 'what do you offer', 'what can you do', 'what you do', 'what do you build', 'what can vonnue do'],
      k: ['mobile', 'web', 'website', 'websites', 'apps', 'develop', 'development', 'what', 'do', 'does', 'service', 'services', 'capability', 'capabilities', 'offer', 'build', 'software', 'engineering', 'advisory', 'managed', 'experience'],
      a: 'Vonnue is a full-service, full-stack technology partner for startups and enterprises. Its capabilities: Technology Advisory, Software Engineering, Data Engineering, Applied AI, Customer Experience, Product Development and Managed Services.',
      v: 'what',
      s: 'So, in short, we build software. For startups and for enterprises, end to end. That covers technology advisory, software engineering, data engineering, applied AI, customer experience, product development, and managed services. Basically, if it needs building or fixing, we’re up for it.',
      l: [['The enterprise journey', ROOT + 'enterprise/'], ['The startup journey', ROOT + 'startup/']] },
    { k: ['work', 'works', 'project', 'projects', 'client', 'clients', 'portfolio', 'case', 'studies', 'customers', 'worked', 'show', 'examples'],
      a: 'Good work brings people back. Vonnue has worked with SES, Grab, The Economist, GIC, Eagle Eye Networks, Manulife and Bosch.',
      v: 'work',
      s: 'Happy to! We’ve worked with some names you’ll know. SES, Grab, The Economist, GIC, Eagle Eye Networks, Manulife, and Bosch. And honestly, the best part is that good work brings people back.',
      l: [['Explore our work', SITE + '/case-studies']] },
    { p: ['how do you work', 'how you work', 'how does vonnue work', 'how do you build', 'how vonnue works', 'way of working'],
      k: ['how', 'process', 'approach', 'values', 'principles', 'care', 'own', 'stay', 'method', 'way'],
      a: 'Three things Vonnue takes seriously. Care: understand the problem, the people and the details before making decisions. Own: take responsibility for delivery, make progress visible, raise risks early and keep clients in control of key decisions. Stay: think beyond launch, share what we know and continue improving the system where agreed.',
      v: 'how',
      s: 'Good question. There are three things we take seriously. First, care. We understand the problem, the people, and the details before deciding anything. Second, own. We take responsibility for delivery, keep progress visible, flag risks early, and you stay in control of the big calls. And third, stay. We think beyond launch, and keep improving things with you.' },
    { k: ['idea', 'startup', 'startups', 'founder', 'founders', 'mvp', 'prototype', 'launch', 'product', 'app', 'early'],
      a: 'An idea worth building is where Vonnue likes to get involved: understanding the business, questioning assumptions and working out what makes sense before getting to work. Then one team designs, engineers and tests it, and stays close through launch and growth.',
      v: 'idea',
      s: 'Oh nice, an idea! That’s exactly where we like to jump in. We’ll sit with you, understand the business, question a few assumptions, and figure out what actually makes sense before building anything. Then one team designs it, builds it, tests it, and sticks around through launch and growth.',
      l: [['Take the startup journey', ROOT + 'startup/'], ['Discuss your idea', SITE + '/contact']] },
    { k: ['enterprise', 'enterprises', 'legacy', 'modernise', 'modernize', 'modernisation', 'modernization', 'old', 'system', 'systems', 'existing', 'migrate', 'migration', 'replace', 'framework', 'organisation', 'organization'],
      a: 'Not everything old needs replacing. The Vonnue Legacy Modernisation Framework is a feature-by-feature approach to modernising existing systems without losing the functionality businesses depend on.',
      v: 'legacy',
      s: 'Ah, legacy systems. Here’s the thing, not everything old needs replacing. We have our own Legacy Modernisation Framework for this. We go feature by feature, modernising what’s there, without losing the things your business depends on.',
      l: [['Take the enterprise journey', ROOT + 'enterprise/'], ['Discuss your challenge', SITE + '/contact']] },
    { k: ['ai', 'harness', 'engine', 'ml', 'machine', 'learning', 'model', 'models', 'data', 'artificial', 'intelligence', 'llm', 'agents'],
      a: 'Vonnue works in Applied AI, ML model training and Data Engineering. Its own Harness Engine is AI-assisted software delivery that connects requirements to code, with traceable decisions and human approval.',
      v: 'ai',
      s: 'Yes, quite a lot actually. We do applied AI, machine learning model training, and data engineering. We’ve also built our own Harness Engine. It’s AI-assisted software delivery that connects requirements to code, with every decision traceable, and a human approving along the way.',
      l: [['See it in the enterprise journey', ROOT + 'enterprise/']] },
    { k: ['price', 'pricing', 'cost', 'costs', 'budget', 'rate', 'rates', 'quote', 'estimate', 'engage', 'engagement', 'hire', 'hiring', 'dedicated', 'contract', 'much'],
      a: 'I don’t have prices to share. The engagement takes shape around the work you need done: dedicated teams and embedded specialists, defined project delivery, ongoing support and improvement, or focused technology advisory. The team can scope it with you.',
      v: 'price',
      s: 'So, I don’t have prices to give you, sorry! It really depends on the work. It could be a dedicated team, a defined project, ongoing support, or some focused advisory. Best thing is to talk to the team, and they’ll scope it with you.',
      l: [['Talk to the team', SITE + '/contact']] },
    { k: ['where', 'location', 'locations', 'office', 'offices', 'based', 'wayanad', 'kerala', 'india', 'singapore', 'luxembourg', 'usa', 'states', 'country', 'presence'],
      a: 'From Wayanad to the world. Vonnue is present in Wayanad, Singapore, Luxembourg and the United States.',
      v: 'where',
      s: 'We started in Wayanad, in Kerala, and that’s still home. We’re also in Singapore, Luxembourg, and the United States. From Wayanad to the world, as we like to say.',
      l: [['Get to know us', SITE + '/about']] },
    { p: ['who are you', 'who is vonnue', 'about vonnue', 'what is vonnue', 'about you'],
      k: ['about', 'who', 'company', 'story', 'vonnue', 'women', 'solar', 'career', 'careers', 'job', 'jobs', 'people', 'culture', 'life'],
      a: 'Vonnue is building a global engineering company where meaningful technology careers can begin close to home. 45% of its engineers are women, and its headquarters is 100% solar-powered.',
      v: 'about',
      s: 'So, Vonnue is building a global engineering company where a meaningful tech career can start close to home. A couple of things we’re proud of. Forty five percent of our engineers are women, and our headquarters runs fully on solar power.',
      l: [['Get to know us', SITE + '/about']] },
    { k: ['contact', 'talk', 'email', 'mail', 'reach', 'call', 'meet', 'speak', 'touch', 'message', 'team'],
      a: 'The quickest way is the contact page. Tell the team what you are working on and they will take it from there.',
      v: 'contact',
      s: 'Sure! The quickest way is the contact page. Just tell the team what you’re working on, and they’ll take it from there.',
      l: [['Contact Vonnue', SITE + '/contact']] },
  ];
  const UNSURE = { a: 'I can only speak to what Vonnue has published here, and I don’t have an answer for that. I can tell you what Vonnue does, how it works, who it has worked with, or put you in touch with the team.',
      v: 'unsure',
      s: 'Hmm, I don’t have an answer for that one, sorry. I can tell you what Vonnue does, how we work, who we’ve worked with, or connect you with the team.', l: [['Contact Vonnue', SITE + '/contact']] };
  const STARTERS = ['What does Vonnue do?', 'Show me your work', 'How do you work?', 'I have an idea', 'We run legacy systems', 'Contact the team'];

  function localAnswer(q) {
    const words = q.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
    let best = null, top = 0;
    KNOW.forEach((e, i) => {
      let s = 0; const flat = ' ' + words.join(' ') + ' ';
      for (const ph of e.p || []) if (flat.includes(' ' + ph + ' ')) s += 5;      // a whole phrase outweighs single words
      for (const w of words) if (e.k.includes(w)) s += (w === 'what' || w === 'do' || w === 'does' || w === 'how' || w === 'who' || w === 'where' || w === 'vonnue' || w === 'show') ? .6 : 2;
      if (s > top) { top = s; best = e; }
    });
    return top >= 2 ? best : UNSURE;          // at least one word that is really about the subject
  }
  async function answer(q) {
    const url = window.VONNUE_GUIDE_ENDPOINT;
    if (url) {
      try {
        const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question: q }) });
        if (r.ok) { const j = await r.json(); if (j && j.answer) return { a: String(j.answer), l: [] }; }
      } catch (err) { console.warn('[guide] endpoint unavailable, answering locally:', err.message); }
    }
    return localAnswer(q);
  }

  /* ── style ── */
  const css = `
  /* the launcher, as on the reference: a round button filled edge to edge with a moving gradient, and on hover
     a soft glow of its own colour swelling out behind it. No label. */
  .guide-btn { position: fixed; z-index: 5; right: clamp(18px, 2.4vw, 40px); bottom: clamp(18px, 2.2vw, 34px); width: 52px; height: 52px; padding: 0; border: 1px solid transparent; border-radius: 50%; background: rgba(235, 247, 255, .1); opacity: 0; transition: opacity 1.2s ease 2.4s, transform .2s ease; }
  .guide-btn.is-in { opacity: 1; }
  .guide-btn:focus-visible { outline: 2px solid #F2F9FF; outline-offset: 4px; }
  .guide-btn:active { transform: scale(.94); }
  .guide-btn__tip { position: absolute; right: calc(100% - 6px); bottom: calc(100% - 4px); width: max-content; max-width: 236px; padding: 11px 14px 10px; border-radius: 12px 12px 3px 12px; background: linear-gradient(100deg, #1E8FE0, #4FC3F7 70%, #8FDCFB); color: #fff; font: 500 10.5px/1.45 Jost, system-ui, sans-serif; letter-spacing: .09em; text-transform: uppercase; text-align: left; box-shadow: 0 8px 26px rgba(3, 9, 8, .32); opacity: 0; visibility: hidden; transform: translate(8px, 8px) scale(.94); transform-origin: 100% 100%; transition: opacity .35s ease, visibility .35s ease, transform .35s cubic-bezier(.33, 1, .68, 1); pointer-events: none; }
  .guide-btn:hover .guide-btn__tip, .guide-btn:focus-visible .guide-btn__tip { opacity: 1; visibility: visible; transform: none; }
  .guide-btn__fill { position: absolute; inset: 0; border-radius: 50%; overflow: hidden; pointer-events: none; }
  .guide-btn__fill canvas { display: block; width: 100%; height: 100%; filter: saturate(1.2) contrast(1.05); }
  .guide-btn__glow { position: absolute; z-index: -1; left: 0; bottom: 0; width: 100%; height: 100%; border-radius: 50%; background: #2FB4F2; filter: blur(12px); opacity: 0; visibility: hidden; transform: scale(.6); transition: opacity .4s ease, visibility .4s ease, transform .4s ease; pointer-events: none; }
  .guide-btn:hover .guide-btn__glow, .guide-btn:focus-visible .guide-btn__glow { opacity: 1; visibility: visible; transform: scale(1); }
  html.guide-open .guide-btn { opacity: 0; pointer-events: none; transition: opacity .3s ease; }

  .guide { position: fixed; z-index: 40; inset: 0; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); align-items: center; color: #F2F9FF; background: radial-gradient(120% 90% at 72% 50%, rgba(10, 36, 64, .9), rgba(4, 14, 26, .95) 62%); backdrop-filter: blur(22px); -webkit-backdrop-filter: blur(22px); opacity: 0; visibility: hidden; transition: opacity .6s ease, visibility 0s linear .6s; font-family: var(--sans, "Jost", sans-serif); }
  .guide.is-open { opacity: 1; visibility: visible; transition: opacity .6s ease; }
  .guide { --wave: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 92 6' preserveAspectRatio='none'%3E%3Cpath d='M0 3C8 .8 15 1 23 3.100S38 5.300 46 2.900 60 .6 69 3s15 2.400 23 0' fill='none' stroke='%23FFFBE7' stroke-width='1.1' stroke-linecap='round'/%3E%3C/svg%3E"); }
  .guide__close { position: absolute; top: clamp(16px, 2.2vw, 34px); right: clamp(16px, 2.2vw, 34px); width: 44px; height: 44px; padding: 0; border: 1px solid rgba(242, 249, 255, .38); border-radius: 50%; background: none; color: #F2F9FF; transition: transform .5s cubic-bezier(.2, .8, .2, 1), border-color .4s ease; }
  .guide__close:hover, .guide__close:focus-visible { transform: rotate(90deg) scale(1.08); border-color: #F2F9FF; outline: none; }
  .guide__close svg { width: 14px; height: 14px; display: block; margin: auto; }
  .guide__talk { grid-column: 1; display: flex; flex-direction: column; justify-content: flex-end; width: min(100%, 560px); max-height: 100vh; margin-left: clamp(24px, 7vw, 120px); padding: 96px 0 clamp(36px, 9vh, 96px); box-sizing: border-box; height: 100%; }
  .guide__name { margin: 0 0 14px; font: 500 10.5px/1 var(--sans, "Jost", sans-serif); letter-spacing: .26em; text-transform: uppercase; color: rgba(242, 249, 255, .62); }
  .guide__log { overflow-y: auto; overscroll-behavior: contain; scrollbar-width: none; display: flex; flex-direction: column; gap: 22px; padding: 30px 0 26px; min-height: 0; mask-image: linear-gradient(to bottom, transparent, #000 26px); -webkit-mask-image: linear-gradient(to bottom, transparent, #000 26px); }
  .guide__log::-webkit-scrollbar { display: none; }
  .guide__log > :first-child { margin-top: auto; }
  .guide__q { align-self: flex-end; max-width: 80%; margin: 0; padding: 10px 18px; border-radius: 22px 22px 4px 22px; background: rgba(242, 249, 255, .12); font: 400 16px/1.45 var(--sans, "Jost", sans-serif); }
  .guide__a { margin: 0; max-width: 34em; font: 400 clamp(19px, 1.7vw, 25px)/1.38 var(--display, "Marcellus", serif); letter-spacing: .005em; text-transform: none; }
  .guide__a--first { font-size: clamp(30px, 3.3vw, 52px); line-height: 1.08; }
  .guide__links { display: flex; flex-wrap: wrap; gap: 8px 22px; margin: 14px 0 0; padding: 0; list-style: none; }
  .guide__links a { color: #F2F9FF; text-decoration: none; padding-bottom: 9px; font: 500 11px/1.4 var(--sans, "Jost", sans-serif); letter-spacing: .2em; text-transform: uppercase; background: var(--wave) repeat-x 0 100% / 92px 6px; }
  .guide__links a:hover, .guide__links a:focus-visible { animation: guide-flow 1.6s linear infinite; outline: none; }
  @keyframes guide-flow { to { background-position: 92px 100%; } }
  .guide__dots { display: inline-flex; gap: 6px; height: 1.38em; align-items: center; }
  .guide__dots i { width: 6px; height: 6px; border-radius: 50%; background: #6FD0FA; animation: guide-dot 1.1s ease-in-out infinite; }
  .guide__dots i:nth-child(2) { animation-delay: .16s; } .guide__dots i:nth-child(3) { animation-delay: .32s; }
  @keyframes guide-dot { 0%, 100% { opacity: .25; transform: translateY(0); } 50% { opacity: 1; transform: translateY(-4px); } }
  .guide__chips { display: flex; flex-wrap: wrap; gap: 8px; margin: 0 0 16px; padding: 0; list-style: none; }
  .guide__chips button { padding: 9px 16px; border: 1px solid rgba(242, 249, 255, .34); border-radius: 999px; background: none; color: #F2F9FF; font: 400 13.5px/1.2 var(--sans, "Jost", sans-serif); transition: background .35s ease, color .35s ease, border-color .35s ease, transform .5s cubic-bezier(.2, .8, .2, 1); }
  .guide__chips button:hover, .guide__chips button:focus-visible { background: #F2F9FF; color: #123A5E; border-color: #F2F9FF; transform: translateY(-2px) rotate(-1deg); outline: none; }
  .guide__form { display: flex; align-items: center; gap: 8px; padding: 6px 6px 6px 22px; border: 1px solid rgba(242, 249, 255, .4); border-radius: 999px; background: rgba(242, 249, 255, .07); transition: border-color .4s ease, box-shadow .5s ease; }
  .guide__form:focus-within { border-color: rgba(242, 249, 255, .85); box-shadow: 0 0 44px rgba(79, 195, 247, .16); }
  .guide__form input { flex: 1; min-width: 0; height: 42px; border: 0; background: none; color: #F2F9FF; font: 400 16px/1 var(--sans, "Jost", sans-serif); outline: none; }
  .guide__form input::placeholder { color: rgba(242, 249, 255, .5); }
  .guide__form button { flex: none; width: 42px; height: 42px; padding: 0; border: 0; border-radius: 50%; background: #F2F9FF; color: #123A5E; transition: transform .5s cubic-bezier(.2, .8, .2, 1); }
  .guide__form button:hover, .guide__form button:focus-visible { transform: scale(1.1) rotate(-8deg); outline: none; }
  .guide__form button svg { width: 15px; height: 15px; display: block; margin: auto; }
  .guide__fine { margin: 12px 0 0 22px; color: rgba(242, 249, 255, .5); font: 400 12px/1.45 var(--sans, "Jost", sans-serif); }
  .guide__orb { grid-column: 2; grid-row: 1; justify-self: center; width: min(40vw, 62vh, 620px); aspect-ratio: 1; pointer-events: none; }
  /* two ways to ask: typing, or speaking */
  .guide__mode { position: absolute; top: clamp(16px, 2.2vw, 34px); left: 50%; transform: translateX(-50%); display: flex; padding: 4px; border: 1px solid rgba(242, 249, 255, .3); border-radius: 999px; background: rgba(242, 249, 255, .06); }
  .guide__mode button { display: flex; align-items: center; gap: 8px; height: 36px; padding: 0 18px; border: 0; border-radius: 999px; background: none; color: rgba(242, 249, 255, .7); font: 500 11px/1 var(--sans, "Jost", sans-serif); letter-spacing: .2em; text-transform: uppercase; transition: background .4s ease, color .4s ease; }
  .guide__mode button svg { width: 14px; height: 14px; }
  .guide__mode button:hover, .guide__mode button:focus-visible { color: #F2F9FF; outline: none; }
  .guide__mode button[aria-pressed="true"] { background: #F2F9FF; color: #123A5E; }
  .guide__voice { display: none; grid-column: 1 / -1; grid-row: 1; flex-direction: column; align-items: center; justify-content: center; height: 100%; padding: 90px 24px 40px; box-sizing: border-box; text-align: center; }
  .guide[data-mode="voice"] .guide__voice { display: flex; }
  .guide[data-mode="voice"] .guide__talk, .guide[data-mode="voice"] .guide__orb { display: none; }
  .guide__ring { position: relative; width: min(46vh, 70vw, 440px); aspect-ratio: 1; padding: 0; border: 0; border-radius: 50%; background: none; flex: none; }
  .guide__ring canvas { position: absolute; inset: -18%; width: 136%; height: 136%; pointer-events: none; }
  .guide__ring svg { position: absolute; left: 50%; top: 50%; width: 26px; height: 26px; margin: -13px; color: rgba(242, 249, 255, .75); transition: opacity .5s ease, transform .5s cubic-bezier(.2, .8, .2, 1); }
  .guide__ring:hover svg, .guide__ring:focus-visible svg { transform: scale(1.15); color: #F2F9FF; }
  .guide__ring:focus-visible { outline: none; }
  .guide__voice[data-state="listening"] .guide__ring svg, .guide__voice[data-state="thinking"] .guide__ring svg, .guide__voice[data-state="speaking"] .guide__ring svg { opacity: 0; }
  .guide__status { margin: clamp(10px, 2.4vh, 26px) 0 0; font: 500 11px/1 var(--sans, "Jost", sans-serif); letter-spacing: .26em; text-transform: uppercase; color: rgba(242, 249, 255, .66); }
  .guide__heard { min-height: 1.4em; margin: 16px 0 0; max-width: 34em; color: rgba(242, 249, 255, .7); font: 400 16px/1.4 var(--sans, "Jost", sans-serif); }
  .guide__spoken { margin: 10px 0 0; max-width: 34em; max-height: 22vh; overflow-y: auto; scrollbar-width: none; font: 400 clamp(18px, 1.55vw, 23px)/1.38 var(--display, "Marcellus", serif); text-transform: none; }
  .guide__voice .guide__links { justify-content: center; }
  .guide__chips--voice { justify-content: center; margin: 18px 0 0; max-width: 40em; }
  .guide__voice:not([data-state="idle"]) .guide__chips--voice { visibility: hidden; }
  .guide__voice .guide__fine { margin: 18px 0 0; max-width: 44em; }
  /* voice, stacked: the ring, then one group of words under it (status, what was heard, the answer, its links),
     then the ready questions set well apart. Sizes follow the window's height so nothing is squeezed. */
  .guide__voice { justify-content: center; padding: 96px 24px 48px; }
  .guide__ring { width: min(32vh, 60vw, 300px); }
  .guide__status { margin-top: clamp(26px, 5vh, 52px); }
  .guide__heard { margin-top: clamp(18px, 3vh, 30px); font-size: 15px; }
  .guide__spoken { margin-top: 12px; max-width: 30em; max-height: 24vh; font: 400 clamp(16px, 1.25vw, 19px)/1.5 var(--sans, "Jost", sans-serif); color: rgba(242, 249, 255, .92); }
  .guide__voice .guide__links { margin-top: 22px; }
  .guide__chips--voice { margin-top: clamp(26px, 4.5vh, 46px); }
  .guide__voice:has(.guide__spoken) .guide__chips--voice { display: none; }      /* once it has answered, the answer has the room */
  .guide__heard:empty { display: none; }
  @media (max-width: 820px) {
    .guide { grid-template-columns: 1fr; }
    .guide__orb { grid-column: 1; align-self: start; margin-top: 70px; width: min(52vw, 30vh); opacity: .85; }
    .guide__talk { margin: 0 auto; width: calc(100% - 40px); padding-bottom: 28px; }
  }
  @media (prefers-reduced-motion: reduce) { .guide__dots i, .guide__links a:hover { animation: none; } }
  /* ── the typed chat: a short column of bubbles that stays centred beside the orb and grows as the talk goes on ── */
  .guide__talk { justify-content: center; width: min(100%, 470px); padding: 96px 0 72px; }
  .guide__name { display: none; }
  .guide__log { flex: 0 1 auto; gap: 10px; padding: 22px 0; mask-image: linear-gradient(to bottom, transparent, #000 22px, #000 calc(100% - 22px), transparent); -webkit-mask-image: linear-gradient(to bottom, transparent, #000 22px, #000 calc(100% - 22px), transparent); }
  .guide__log > :first-child { margin-top: 0; }
  .guide__log > * { animation: guide-in .5s cubic-bezier(.2, .8, .2, 1) both; }
  @keyframes guide-in { from { opacity: 0; transform: translateY(10px) scale(.98); } }
  .guide__a, .guide__a--first { align-self: flex-start; max-width: 88%; margin: 0; padding: 9px 14px; border-radius: 14px 14px 14px 4px; background: rgba(242, 249, 255, .11); border: 1px solid rgba(242, 249, 255, .08); font: 400 15px/1.45 var(--sans, "Jost", sans-serif); letter-spacing: 0; text-transform: none; color: #F2F9FF; }
  .guide__q { max-width: 80%; padding: 9px 14px; border-radius: 14px 14px 4px 14px; background: linear-gradient(120deg, #4FC3F7, #8FDCFB); color: #0B2A47; font: 500 15px/1.45 var(--sans, "Jost", sans-serif); }
  .guide__a--think { font-style: italic; color: rgba(242, 249, 255, .8); }
  .guide__a i { font-style: normal; opacity: .5; }             /* letters still resolving */
  .guide__act { align-self: flex-start; display: flex; flex-wrap: wrap; gap: 8px; margin: 2px 0 0; }
  .guide__act a { display: inline-flex; align-items: center; gap: 8px; height: 34px; padding: 0 16px; border-radius: 999px; background: linear-gradient(120deg, #4FC3F7, #8FDCFB); color: #0B2A47; text-decoration: none; font: 500 13px/1 var(--sans, "Jost", sans-serif); transition: transform .5s cubic-bezier(.2, .8, .2, 1), box-shadow .4s ease; }
  .guide__act a:hover, .guide__act a:focus-visible { transform: translateY(-2px); box-shadow: 0 8px 26px rgba(79, 195, 247, .3); outline: none; }
  .guide__act a svg { width: 11px; height: 11px; transition: transform .4s ease; } .guide__act a:hover svg { transform: translateX(3px); }
  .guide__next { align-self: flex-start; display: flex; flex-wrap: wrap; gap: 6px; margin: 2px 0 0; padding: 0; list-style: none; max-width: 92%; }
  .guide__next button { display: inline-flex; align-items: center; gap: 7px; height: 28px; padding: 0 12px 0 9px; border: 1px solid rgba(242, 249, 255, .28); border-radius: 999px; background: rgba(242, 249, 255, .04); color: rgba(242, 249, 255, .82); font: 400 12px/1 var(--sans, "Jost", sans-serif); transition: background .35s ease, color .35s ease, border-color .35s ease, transform .4s cubic-bezier(.2, .8, .2, 1); }
  .guide__next button svg { width: 10px; height: 10px; opacity: .6; }
  .guide__next button:hover, .guide__next button:focus-visible { background: rgba(242, 249, 255, .14); border-color: rgba(242, 249, 255, .7); color: #F2F9FF; transform: translateY(-1px); outline: none; }
  .guide__talk > .guide__chips { justify-content: center; gap: 7px; margin: 14px 0 14px; transition: opacity .4s ease; }
  .guide__talk > .guide__chips button { padding: 7px 13px; font-size: 12.5px; background: rgba(242, 249, 255, .06); border-color: rgba(242, 249, 255, .2); }
  .guide__talk.is-talking > .guide__chips { display: none; }
  .guide__form { position: relative; isolation: isolate; margin-top: 14px; padding: 5px 5px 5px 20px; border: 0; background: #F2F9FF; box-shadow: 0 0 0 rgba(79, 195, 247, 0); transition: box-shadow .6s ease; }
  .guide__talk:not(.is-talking) .guide__form { margin-top: 0; }
  .guide__form:focus-within { border: 0; box-shadow: 0 0 34px rgba(79, 195, 247, .22); }
  .guide__form::before { content: ""; position: absolute; z-index: -1; inset: -7px; border-radius: 999px; background: conic-gradient(from var(--turn, 0deg), #4FC3F7, #4FB6F2, rgba(242, 249, 255, .2), #4FC3F7, #1E8FE0, #4FC3F7); filter: blur(11px); opacity: 0; transition: opacity .6s ease; }
  .guide__talk.is-busy .guide__form::before { opacity: .85; animation: guide-turn 2.4s linear infinite; }
  @property --turn { syntax: "<angle>"; inherits: false; initial-value: 0deg; }
  @keyframes guide-turn { to { --turn: 360deg; } }
  .guide__form::after { content: ""; position: absolute; z-index: -1; inset: 0; border-radius: 999px; background: #F2F9FF; }
  .guide__form input { height: 38px; color: #0B2A47; font-size: 15px; }
  .guide__form input::placeholder { color: rgba(11, 42, 71, .5); }
  .guide__form button { width: 38px; height: 38px; background: linear-gradient(120deg, #4FC3F7, #8FDCFB); color: #0B2A47; }
  .guide__form button .stop { display: none; width: 11px; height: 11px; margin: auto; border-radius: 2px; background: #E0473C; }
  .guide__talk.is-busy .guide__form button { background: none; } .guide__talk.is-busy .guide__form button svg { display: none; } .guide__talk.is-busy .guide__form button .stop { display: block; }
  .guide__fine { margin: 10px 0 0; text-align: center; font-size: 11.5px; }
  `;
  document.head.appendChild(Object.assign(document.createElement('style'), { textContent: css }));

  /* ── structure ── */
  const btn = document.createElement('button');
  btn.className = 'guide-btn'; btn.type = 'button'; btn.setAttribute('aria-label', 'Nova, Vonnue’s AI assistant'); btn.setAttribute('aria-haspopup', 'dialog');
  btn.innerHTML = '<span class="guide-btn__fill"><canvas width="104" height="104" aria-hidden="true"></canvas></span><span class="guide-btn__glow" aria-hidden="true"></span><span class="guide-btn__tip" aria-hidden="true">I’m Nova, Vonnue’s AI assistant. Click to interact with me.</span>';

  const box = document.createElement('div');
  box.className = 'guide'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Nova, Vonnue’s AI assistant'); box.inert = true;
  box.innerHTML = `
    <canvas class="guide__orb" aria-hidden="true"></canvas>
    <div class="guide__talk">
      <p class="guide__name">Nova</p>
      <div class="guide__log" aria-live="polite"></div>
      <ul class="guide__chips"></ul>
      <form class="guide__form" autocomplete="off">
        <input type="text" name="q" maxlength="300" placeholder="Ask about Vonnue…" aria-label="Ask about Vonnue" enterkeyhint="send">
        <button type="submit" aria-label="Ask"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 13 13 3M5.5 3H13v7.5"/></svg><span class="stop" aria-hidden="true"></span></button>
      </form>
      <p class="guide__fine">Answers come from Vonnue’s published content. Nothing you type leaves this page.</p>
    </div>
    <div class="guide__voice" data-state="idle">
      <button class="guide__ring" type="button" aria-label="Speak to the guide">
        <canvas aria-hidden="true"></canvas>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg>
      </button>
      <p class="guide__status" aria-live="polite">Tap and speak</p>
      <p class="guide__heard"></p>
      <div class="guide__said" aria-live="polite"></div>
      <ul class="guide__chips guide__chips--voice"></ul>
    </div>
    <div class="guide__mode" role="group" aria-label="How to ask">
      <button type="button" data-mode="chat" aria-pressed="true"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 3.5h11v7h-6l-3 2.5v-2.5h-2z"/></svg>Chat</button>
      <button type="button" data-mode="voice" aria-pressed="false"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" aria-hidden="true"><path d="M3 6.5v3M5.5 4.5v7M8 2.5v11M10.500 4.500v7M13 6.500v3"/></svg>Voice</button>
    </div>
    <button class="guide__close" type="button" aria-label="Close the guide"><svg viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" aria-hidden="true"><path d="M2 2l10 10M12 2 2 12"/></svg></button>`;
  document.body.append(btn, box);
  requestAnimationFrame(() => btn.classList.add('is-in'));

  const log = box.querySelector('.guide__log'), chips = box.querySelector('.guide__chips'), form = box.querySelector('.guide__form'), input = form.querySelector('input'), fine = box.querySelector('.guide__fine');
  if (window.VONNUE_GUIDE_ENDPOINT) fine.textContent = 'The guide is an AI and can make mistakes. Please don’t share sensitive details.';
  STARTERS.forEach(t => { const li = document.createElement('li'), b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.addEventListener('click', () => ask(t)); li.append(b); chips.append(li); });

  /* ── the conversation ── */
  let busy = false, energy = 0, turn = 0;               // energy: how lively the orb is (0 resting, 1 thinking); turn: which question we are on
  const talk = box.querySelector('.guide__talk'), sendBtn = form.querySelector('button');
  const down = () => { log.scrollTop = log.scrollHeight; };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const GLYPHS = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789=+-#';
  const noise = n => { let o = ''; for (let k = 0; k < n; k++) o += GLYPHS[Math.floor(Math.random() * GLYPHS.length)]; return o; };
  /* text resolves out of scrambled letters, a few characters at a time: settled text, then a short unsettled tail */
  function decode(el, text, mine, speed) {
    if (reduced) { el.textContent = text; return Promise.resolve(); }
    return new Promise(res => { let i = 0;
      const t = setInterval(() => {
        if (mine !== turn && mine >= 0) { clearInterval(t); res(); return; }
        i = Math.min(text.length, i + (speed || 3)); el.textContent = text.slice(0, i);
        if (i < text.length) { const tail = document.createElement('i'); tail.textContent = noise(Math.min(3, text.length - i)); el.append(tail); } else { clearInterval(t); res(); }
        down();
      }, 26); });
  }
  const FOLLOW = { hello: ['What does Vonnue do?', 'Show me your work', 'How do you work?'], what: ['Show me your work', 'How do you work?', 'Tell me about applied AI'], work: ['How do you work?', 'I have an idea', 'Contact the team'], how: ['How much does it cost?', 'I have an idea', 'We run legacy systems'],
    idea: ['How do you work?', 'How much does it cost?', 'Contact the team'], legacy: ['Tell me about applied AI', 'Show me your work', 'Contact the team'], ai: ['Show me your work', 'How do you work?', 'Contact the team'], price: ['Contact the team', 'How do you work?'],
    where: ['Who is Vonnue?', 'Contact the team'], about: ['What does Vonnue do?', 'Where are you based?', 'Show me your work'], contact: ['What does Vonnue do?', 'Show me your work'], unsure: ['What does Vonnue do?', 'How do you work?', 'Contact the team'] };
  const ARROW = '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 6h8M6.500 2.500 10 6l-3.500 3.500"/></svg>';
  const TURN = '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.500 2v3.500a2 2 0 0 0 2 2H10M7.500 5 10 7.500 7.500 10"/></svg>';
  function bubble(cls, text) { const p = document.createElement('p'); p.className = cls; if (text) p.textContent = text; log.append(p); down(); return p; }
  /* after an answer: a button to the page it points to, then a few things to ask next */
  function after(entry, asked) {
    if (entry.l && entry.l.length) { const d = document.createElement('div'); d.className = 'guide__act';
      for (const [t, href] of entry.l.slice(0, 2)) { const a = document.createElement('a'); a.href = href; a.innerHTML = '<span></span>' + ARROW; a.firstChild.textContent = t; d.append(a); }
      log.append(d); }
    const next = (FOLLOW[entry.v] || FOLLOW.unsure).filter(t => t.toLowerCase() !== (asked || '').toLowerCase());
    const ul = document.createElement('ul'); ul.className = 'guide__next';
    for (const t of next) { const li = document.createElement('li'), b = document.createElement('button'); b.type = 'button'; b.innerHTML = TURN + '<span></span>'; b.lastChild.textContent = t; b.addEventListener('click', () => ask(t)); b.addEventListener('pointerenter', () => SFX.hover()); li.append(b); ul.append(li); }
    log.append(ul); down();
  }
  function say(entry, first) {                          // the greeting: it thinks for a moment, then resolves
    const p = bubble('guide__a guide__a--think', '·');
    return sleep(reduced ? 0 : 700).then(() => { p.classList.remove('guide__a--think'); return decode(p, entry.a, -1); });
  }
  function settle() { busy = false; energy = 0; talk.classList.remove('is-busy'); sendBtn.setAttribute('aria-label', 'Ask'); }
  async function ask(text) {
    const q = text.trim(); if (!q || busy) return;
    const mine = ++turn; busy = true; input.value = ''; energy = 1;
    talk.classList.add('is-talking', 'is-busy'); sendBtn.setAttribute('aria-label', 'Stop');
    log.querySelectorAll('.guide__next').forEach(el => el.remove());                 // old suggestions make way
    bubble('guide__q', q);
    const wait = bubble('guide__a guide__a--think');
    const musing = (async () => { for (const w of ['Hmm…', 'Let me check…', 'One moment…']) { if (mine !== turn || !wait.isConnected) return; await decode(wait, w, mine, 1); await sleep(900); } })();
    const [entry] = await Promise.all([answer(q), sleep(reduced ? 0 : 1900)]);
    if (mine !== turn) { wait.remove(); return; }
    turn++; await musing; turn = mine;                                                // let the musing line finish its word, then replace it
    wait.remove(); const p = bubble('guide__a'); energy = .55;
    await decode(p, entry.a, mine);
    if (mine !== turn) return;
    after(entry, q); settle();
  }
  function stopAnswer() { if (!busy) return; turn++; log.querySelectorAll('.guide__a--think').forEach(el => el.remove()); log.querySelectorAll('.guide__a i').forEach(el => el.remove()); settle(); }
  sendBtn.addEventListener('click', e => { if (busy) { e.preventDefault(); stopAnswer(); } });
  form.addEventListener('submit', e => { e.preventDefault(); ask(input.value); });

  /* ── the orb: a slow light among leaves ── */
  const cv = box.querySelector('.guide__orb'), g = cv.getContext('2d');
  let raf = 0, live = 0, t0 = 0;
  function orb(now) {
    const dpr = Math.min(devicePixelRatio || 1, 2), s = Math.round(cv.clientWidth * dpr);
    if (s && cv.width !== s) cv.width = cv.height = s;
    const w = cv.width, t = (now - t0) / 1000; live += (energy - live) * .05;
    g.clearRect(0, 0, w, w); g.globalCompositeOperation = 'lighter';
    const c = w / 2, R = w * .3 * (1 + .03 * Math.sin(t * .9) + .05 * live * Math.sin(t * 6));
    const blobs = [['20, 80, 170', 1.25, 0, 0, .55], ['120, 215, 250', .78, .9, .16, .5], ['79, 195, 247', .6, 2.6, .2, .42], ['242, 249, 255', .34, 4.4, .1, .5], ['40, 130, 230', .9, 3.5, .24, .4]];
    for (const [rgb, size, ph, drift, alpha] of blobs) {
      const sp = .35 + live * 1.4, x = c + Math.cos(t * sp + ph) * R * drift * 1.6, y = c + Math.sin(t * sp * .8 + ph * 1.7) * R * drift * 1.6, r = R * size * (1 + .06 * Math.sin(t * 1.3 + ph));
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, `rgba(${rgb}, ${alpha})`); gr.addColorStop(.55, `rgba(${rgb}, ${alpha * .35})`); gr.addColorStop(1, `rgba(${rgb}, 0)`);
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    g.globalCompositeOperation = 'source-over'; g.strokeStyle = `rgba(242, 249, 255, ${.16 + .2 * live})`; g.lineWidth = Math.max(1, w / 520);
    for (let k = 0; k < 2; k++) { g.beginPath(); g.ellipse(c, c, R * (1.06 + k * .2), R * (.98 + k * .16), t * (.12 + k * .07) * (k ? -1 : 1), 0, 7); g.stroke(); }
    if (!reduced) raf = requestAnimationFrame(orb);
  }

  /* the launcher's own small gradient: bright leaf, gold and cream turning slowly, so it reads on any picture */
  {
    const c = btn.querySelector('canvas'), x = c.getContext('2d'), W = c.width;
    const spots = [['190, 232, 255', .7, 0, .95], ['60, 150, 240', .62, 2.1, .9], ['120, 215, 250', .6, 4.2, .9], ['150, 170, 255', .45, 5.3, .7]];
    const draw = now => {
      const t = now / 1000;
      x.globalCompositeOperation = 'source-over'; x.filter = 'none'; x.fillStyle = '#4FB6F2'; x.fillRect(0, 0, W, W);
      for (const [rgb, size, ph, al] of spots) {
        const px = W / 2 + Math.cos(t * .5 + ph) * W * .3, py = W / 2 + Math.sin(t * .4 + ph * 1.6) * W * .3, r = W * size;
        const gr = x.createRadialGradient(px, py, 0, px, py, r); gr.addColorStop(0, `rgba(${rgb}, ${al})`); gr.addColorStop(1, `rgba(${rgb}, 0)`);
        x.fillStyle = gr; x.fillRect(0, 0, W, W);
      }
      // a soft band of light that rolls across the sphere, as a wave
      x.save(); x.translate(W / 2, W / 2); x.rotate(-.42 + Math.sin(t * .23) * .5); x.filter = `blur(${W * .07}px)`;
      const mid = Math.sin(t * .45) * W * .16, th = W * (.15 + .05 * Math.sin(t * .6 + 1));
      x.beginPath();
      for (let i = 0; i <= 24; i++) { const u = -W * .8 + i * W * 1.6 / 24; x.lineTo(u, mid - th + Math.sin(u / W * 4.4 + t * .9) * W * .13); }
      for (let i = 24; i >= 0; i--) { const u = -W * .8 + i * W * 1.6 / 24; x.lineTo(u, mid + th + Math.sin(u / W * 4.4 + t * .9 + .9) * W * .13); }
      x.closePath(); x.fillStyle = 'rgba(255, 255, 255, .92)'; x.fill(); x.restore();
      const rim = x.createRadialGradient(W / 2, W / 2, W * .3, W / 2, W / 2, W * .52); rim.addColorStop(0, 'rgba(40, 120, 220, 0)'); rim.addColorStop(1, 'rgba(40, 120, 220, .35)');
      x.filter = 'none'; x.fillStyle = rim; x.fillRect(0, 0, W, W);
      if (!reduced && !document.documentElement.classList.contains('guide-open')) requestAnimationFrame(draw); else if (!reduced) setTimeout(() => requestAnimationFrame(draw), 400);
    };
    requestAnimationFrame(draw);
  }

  /* ── voice: a ring of light that moves with whoever is speaking ──
     Speech in and out is the browser's own (Web Speech); the answers are the same ones the chat gives. */
  const voice = box.querySelector('.guide__voice'), ringBtn = voice.querySelector('.guide__ring'), rc = ringBtn.querySelector('canvas'), rg = rc.getContext('2d');
  const statusEl = voice.querySelector('.guide__status'), heardEl = voice.querySelector('.guide__heard'), saidEl = voice.querySelector('.guide__said');
  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition, synth = window.speechSynthesis;
  let speaking = null, clip = null, mode = 'chat', vstate = 'idle', rec = null, level = 0, target = 0, mic = null, micData = null, ringRaf = 0;
  const STRANDS = [['90, 190, 250', 0, 1], ['150, 170, 255', 1.3, -1], ['60, 160, 235', 2.6, 1], ['60, 150, 240', 3.9, -1], ['150, 225, 255', 5.1, 1], ['225, 243, 255', .7, -1]];
  function hear(t) {                                           // how loud the voice is right now, 0 to 1
    if (micData) { mic.getByteTimeDomainData(micData); let e = 0; for (const v of micData) e += (v - 128) * (v - 128); target = Math.min(1, Math.sqrt(e / micData.length) / 26); }
    else if (vstate === 'speaking' && clip && env) target = .1 + .9 * (env[Math.floor(clip.currentTime * 30)] || 0);
    else if (vstate === 'speaking') target = .35 + .65 * Math.abs(Math.sin(t * 7.3) * Math.sin(t * 2.9 + 1) + .25 * Math.sin(t * 13));
    else if (vstate === 'thinking') target = .3 + .15 * Math.sin(t * 5);
    else if (vstate === 'listening') target = .16 + .08 * Math.sin(t * 3);
    else target = 0;
    level += (target - level) * (target > level ? .3 : .08);
  }
  const ss = v => { v = Math.max(0, Math.min(1, v)); return v * v * (3 - 2 * v); };
  const drawVoice = now => ring(now);
  /* The ring has a manner for each thing it is doing, and eases from one to the next:
     at rest it breathes; listening, ripples fall in toward it; thinking, it draws tight and a light runs round it;
     speaking, its strands part with the voice and ripples roll outward. It draws itself in when voice mode opens. */
  let born = 0, last = 0, spin = 0, flash = -9; const W8 = { idle: 1, listening: 0, thinking: 0, speaking: 0 };
  function ring(now) {
    const dpr = Math.min(devicePixelRatio || 1, 2), s = Math.round(rc.clientWidth * dpr); if (s && rc.width !== s) rc.width = rc.height = s;
    const w = rc.width, c = w / 2, t = now / 1000, dt = Math.min(.05, last ? (now - last) / 1000 : .016); last = now;
    if (!born) born = now;
    hear(t);
    for (const k in W8) W8[k] += ((vstate === k ? 1 : 0) - W8[k]) * Math.min(1, dt * 5);          // ease between manners
    const wL = W8.listening, wT = W8.thinking, wS = W8.speaking, wI = W8.idle;
    const age = reduced ? 9 : (now - born) / 1000, grow = ss(age / .9), drawn = reduced ? 1 : ss((age - .1) / 1.1);
    spin += dt * (.22 + .5 * level + 1.5 * wT);                 // turns faster while it thinks, without ever jumping
    const R = w * .27 * (.6 + .4 * grow) * (1 + .022 * wI * Math.sin(t * 1.25) - .05 * wT + .03 * wS * level);
    rg.clearRect(0, 0, w, w);
    // the glow pooled inside the ring, low down
    const pool = rg.createRadialGradient(c, c + R * .55, 0, c, c + R * .55, R * 1.1); pool.addColorStop(0, `rgba(60, 150, 240, ${(.26 + .34 * level + .1 * wT) * grow})`); pool.addColorStop(1, 'rgba(60, 150, 240, 0)');
    rg.save(); rg.beginPath(); rg.arc(c, c, R * .98, 0, 7); rg.clip(); rg.fillStyle = pool; rg.fillRect(0, 0, w, w); rg.restore();
    rg.globalCompositeOperation = 'lighter'; rg.lineCap = 'round';
    // ripples: falling in while it listens, rolling out while it speaks
    rg.lineWidth = Math.max(1, w * .0022);
    for (let k = 0; k < 3; k++) {
      if (wL > .02) { const p = (t * .55 + k / 3) % 1; rg.strokeStyle = `rgba(140, 215, 250, ${wL * p * (1 - p) * 4 * (.1 + .3 * level)})`; rg.beginPath(); rg.arc(c, c, R * (1.5 - .46 * p), 0, 7); rg.stroke(); }
      if (wS > .02) { const p = (t * .5 + k / 3) % 1; rg.strokeStyle = `rgba(110, 200, 250, ${wS * (1 - p) * (1 - p) * (.08 + .3 * level)})`; rg.beginPath(); rg.arc(c, c, R * (1.04 + .62 * p), 0, 7); rg.stroke(); }
    }
    const fl = (now - flash) / 1000; if (fl < .8) { rg.strokeStyle = `rgba(242, 249, 255, ${.5 * (1 - fl / .8) * (1 - fl / .8)})`; rg.lineWidth = Math.max(1, w * .003); rg.beginPath(); rg.arc(c, c, R * (1 + .5 * ss(fl / .8)), 0, 7); rg.stroke(); }   // a pulse each time its manner changes
    const spread = (.012 + .085 * level) * (1 - .7 * wT) + .006 * wL;   // how far the strands part: one clean ring at rest, a loose weave when there is a voice
    for (const [rgb, ph, dir] of STRANDS) {
      const pts = 96, rot = spin * dir + ph, sq = 1 - spread * .9 * (1 + Math.sin(t * .8 + ph)) / 2, upto = Math.round(pts * drawn), a0 = rot * .6;
      const path = () => { rg.beginPath(); for (let i = 0; i <= upto; i++) { const a = i / pts * Math.PI * 2, r = R * (1 + spread * (Math.sin(a * 2 + rot * 1.7 + ph) + .6 * Math.sin(a * 3 - rot * 2.3 + ph * 2) + level * (.5 + .5 * wS) * Math.sin(a * 5 + t * 6 * dir + ph) + wS * level * .35 * Math.sin(a * 9 - t * 9 * dir)));
        const x = Math.cos(a) * r, y = Math.sin(a) * r * sq, cs = Math.cos(a0), sn = Math.sin(a0); rg[i ? 'lineTo' : 'moveTo'](c + x * cs - y * sn, c + x * sn + y * cs); } if (drawn >= 1) rg.closePath(); };
      path(); rg.strokeStyle = `rgba(${rgb}, ${(.045 + .04 * level) * grow})`; rg.lineWidth = w * (.026 + .02 * level); rg.shadowColor = `rgba(${rgb}, .7)`; rg.shadowBlur = w * .045; rg.stroke();
      path(); rg.strokeStyle = `rgba(${rgb}, ${(.34 + .3 * level) * grow})`; rg.lineWidth = Math.max(1, w * .0036); rg.shadowBlur = w * .01; rg.stroke();
    }
    if (wT > .02) {                                              // thinking: a light runs round the ring, trailing off behind it
      rg.shadowColor = 'rgba(225, 243, 255, .9)'; rg.shadowBlur = w * .02;
      for (let k = 0; k < 14; k++) { const a = t * 3.4 - k * .085; rg.strokeStyle = `rgba(225, 243, 255, ${wT * .8 * Math.pow(1 - k / 14, 2)})`; rg.lineWidth = w * (.0075 - .0003 * k); rg.beginPath(); rg.arc(c, c, R, a - .09, a); rg.stroke(); }
    }
    rg.shadowBlur = 0;
    for (let i = 0; i < 18; i++) {                            // motes inside, only while there is a voice
      const a = i * 2.4 + t * (.2 + .25 * wS), rr = R * (.25 + .6 * ((i * .37) % 1)), tw = .5 + .5 * Math.sin(t * 3 + i * 1.9);
      rg.fillStyle = `rgba(242, 249, 255, ${.75 * level * tw})`; rg.beginPath(); rg.arc(c + Math.cos(a) * rr, c + R * .25 + Math.sin(a) * rr * .45, w * .0028, 0, 7); rg.fill();
    }
    rg.globalCompositeOperation = 'source-over';
    if (!reduced) ringRaf = requestAnimationFrame(drawVoice);
  }
  /* how loud a recorded answer is, moment by moment, so the ring moves with the words actually being said */
  const ENV = {}; let env = null;
  async function loudness(url) {
    if (ENV[url]) return ENV[url];
    const AC = window.AudioContext || window.webkitAudioContext, ac = new AC(), buf = await ac.decodeAudioData(await (await fetch(url)).arrayBuffer()); ac.close();
    const d = buf.getChannelData(0), step = Math.floor(buf.sampleRate / 30), out = new Float32Array(Math.ceil(d.length / step)); let max = 1e-6;
    for (let i = 0; i < out.length; i++) { let e = 0; const a = i * step, b = Math.min(d.length, a + step); for (let k = a; k < b; k += 4) e += d[k] * d[k]; out[i] = Math.sqrt(e / ((b - a) / 4)); if (out[i] > max) max = out[i]; }
    for (let i = 0; i < out.length; i++) out[i] = Math.pow(out[i] / max, .6);
    return ENV[url] = out;
  }
  /* the guide's own voice: the most natural English voice this browser has, the same one every time */
  let theVoice = null;
  function pickVoice() {
    if (theVoice || !synth) return theVoice;
    const all = synth.getVoices().filter(v => /^en[-_]/i.test(v.lang)); if (!all.length) return null;
    const score = v => (/natural|neural/i.test(v.name) ? 20 : 0) + (/online|google/i.test(v.name) ? 3 : 0) + (/en[-_]IN/i.test(v.lang) ? 4 : /en[-_]GB/i.test(v.lang) ? 3 : 0) + (/neerja|sonia|libby|female|samantha|serena/i.test(v.name) ? 2 : 0);
    return theVoice = all.sort((a, b) => score(b) - score(a))[0];
  }
  if (synth) { pickVoice(); synth.addEventListener && synth.addEventListener('voiceschanged', () => { theVoice = null; pickVoice(); }); }
  STARTERS.slice(0, 4).forEach(t => { const li = document.createElement('li'), b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.addEventListener('click', () => { if (vstate === 'idle') reply(t); }); li.append(b); voice.querySelector('.guide__chips--voice').append(li); });
  const WORDS = { idle: 'Tap and speak', listening: 'Listening…', thinking: 'One moment…', speaking: 'Tap to stop' };
  function setV(st, text) { if (st !== vstate) { flash = performance.now(); if (mode === 'voice' && box.classList.contains('is-open')) SFX[st]?.(); } vstate = st; voice.dataset.state = st; statusEl.textContent = text || WORDS[st]; if (reduced) requestAnimationFrame(drawVoice); }
  async function hearMic() {                                    // the ring follows the visitor's own voice while it listens
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const AC = window.AudioContext || window.webkitAudioContext, ac = new AC(), an = ac.createAnalyser(); an.fftSize = 512;
      ac.createMediaStreamSource(stream).connect(an); mic = an; micData = new Uint8Array(an.fftSize); mic.__stop = () => { stream.getTracks().forEach(tr => tr.stop()); ac.close(); };
    } catch { /* no microphone level: the ring still moves on its own */ }
  }
  function dropMic() { if (mic && mic.__stop) mic.__stop(); mic = null; micData = null; }
  function stopVoice() { if (rec) { try { rec.abort(); } catch {} rec = null; } speaking = null; if (synth) synth.cancel(); if (clip) { clip.pause(); clip = null; } dropMic(); setV('idle'); }
  async function reply(q) {
    dropMic(); if (clip) { clip.pause(); clip = null; } heardEl.textContent = '“' + q + '”'; setV('thinking');
    const entry = await answer(q);
    saidEl.innerHTML = ''; const p = document.createElement('p'); p.className = 'guide__spoken'; p.textContent = entry.a; saidEl.append(p);
    if (entry.l && entry.l.length) { const ul = document.createElement('ul'); ul.className = 'guide__links'; for (const [tx, href] of entry.l) { const li = document.createElement('li'), a = document.createElement('a'); a.textContent = tx; a.href = href; li.append(a); ul.append(li); } saidEl.append(ul); }
    const byBrowser = () => {
      if (!synth) { setV('idle'); return; }
      const u = new SpeechSynthesisUtterance(entry.s || entry.a), v = pickVoice(); if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'en-GB'; u.rate = 1.02; u.pitch = 1.04;
      u.onend = u.onerror = () => { if (speaking === u && vstate === 'speaking') setV('idle'); };
      speaking = u;                                     // held here: a browser can drop an utterance nothing else refers to
      setV('speaking');
      const go = () => { if (speaking !== u) return; synth.resume(); synth.speak(u); };
      // cancelling and speaking in the same breath makes some browsers swallow the new sentence
      if (synth.speaking || synth.pending) { synth.cancel(); setTimeout(go, 120); } else go();
    };
    if (!entry.v) return byBrowser();
    // a recorded answer in the guide's own voice; the browser's voice only if the recording can't play
    clip = new Audio(ROOT + 'voice/' + entry.v + '.mp3'); const mine = clip; env = null; loudness(mine.src).then(e => { if (clip === mine) env = e; }).catch(() => {});
    mine.onended = () => { if (clip === mine && vstate === 'speaking') setV('idle'); };
    mine.onerror = () => { if (clip === mine) { clip = null; byBrowser(); } };
    setV('speaking'); mine.play().catch(() => { if (clip === mine) { clip = null; byBrowser(); } });
    return;
  }
  function listen() {
    if (!Rec) { setV('idle', 'Voice isn’t available in this browser. Use chat instead.'); return; }
    speaking = null; if (synth) synth.cancel(); if (clip) { clip.pause(); clip = null; }
    saidEl.innerHTML = ''; heardEl.textContent = '';
    rec = new Rec(); rec.lang = 'en-IN'; rec.interimResults = true; rec.maxAlternatives = 1;
    let final = '';
    rec.onresult = e => { let txt = ''; for (const r of e.results) { txt += r[0].transcript; if (r.isFinal) final = txt; } heardEl.textContent = txt; };
    rec.onerror = e => { rec = null; dropMic(); setV('idle', e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'The microphone is blocked. Allow it, or use chat.' : e.error === 'no-speech' ? 'I didn’t catch that. Tap and try again.' : 'Voice didn’t work just now. Tap to try again.'); };
    rec.onend = () => { if (!rec) return; rec = null; if (final.trim()) reply(final.trim()); else { dropMic(); if (vstate === 'listening') setV('idle', 'I didn’t catch that. Tap and try again.'); } };
    try { rec.start(); setV('listening'); hearMic(); } catch { rec = null; setV('idle', 'Voice didn’t work just now. Tap to try again.'); }
  }
  ringBtn.addEventListener('click', () => { if (vstate === 'idle') listen(); else stopVoice(); });
  function setMode(m) {
    if (m === mode) return; mode = m; box.dataset.mode = m;
    box.querySelectorAll('.guide__mode button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === m)));
    cancelAnimationFrame(raf); cancelAnimationFrame(ringRaf); stopVoice();
    if (m === 'voice') { if (!Rec) setV('idle', 'Voice isn’t available in this browser. Use chat instead.'); born = 0; ringRaf = requestAnimationFrame(drawVoice); ringBtn.focus({ preventScroll: true }); }
    else { raf = requestAnimationFrame(orb); input.focus({ preventScroll: true }); }
  }
  box.querySelectorAll('.guide__mode button').forEach(b => b.addEventListener('click', () => setMode(b.dataset.mode)));
  box.dataset.mode = 'chat';

  /* ── opening and closing ── */
  let opened = false, greeted = false;
  /* The assistant's own sounds: soft synthetic tones with a short echo, made here, no files. The forest's ambience
     falls silent while the assistant is open. They stay quiet if the visitor has turned the site's sound off. */
  let gctx = null, gout = null;
  const soundOn = () => { try { return sessionStorage.getItem('vonnue-sound') !== 'off'; } catch { return true; } };
  function tone(f0, f1, dur, gain, type, delay) {
    if (!soundOn()) return;
    try {
      if (!gctx) { gctx = new (window.AudioContext || window.webkitAudioContext)(); gout = gctx.createGain(); gout.gain.value = .9; gout.connect(gctx.destination);
        const dl = gctx.createDelay(.5), fb = gctx.createGain(), wet = gctx.createGain(); dl.delayTime.value = .17; fb.gain.value = .34; wet.gain.value = .4; gout.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(wet); wet.connect(gctx.destination); }
      if (gctx.state !== 'running') { gctx.resume().catch(() => {}); if (gctx.state !== 'running') return; }
      const t = gctx.currentTime + (delay || 0), o = gctx.createOscillator(), g = gctx.createGain();
      o.type = type || 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + Math.min(.03, dur * .3)); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
      o.connect(g).connect(gout); o.start(t); o.stop(t + dur + .05);
    } catch {}
  }
  const SFX = {
    open: () => { tone(220, 440, .7, .05, 'sine'); tone(330, 660, .7, .04, 'triangle', .08); tone(1320, 1980, .5, .018, 'sine', .22); },
    close: () => { tone(660, 330, .45, .04, 'sine'); tone(440, 220, .5, .03, 'triangle', .05); },
    hover: () => tone(1180, 1560, .09, .016, 'sine'),
    listening: () => { tone(660, 680, .14, .045, 'sine'); tone(990, 1010, .2, .04, 'sine', .1); },
    thinking: () => { for (let k = 0; k < 3; k++) tone(1400 + k * 180, 1380 + k * 180, .07, .02, 'triangle', k * .11); },
    speaking: () => { tone(294, 392, .35, .04, 'sine'); tone(588, 784, .3, .02, 'sine', .04); },
    idle: () => { tone(880, 860, .14, .035, 'sine'); tone(587, 570, .22, .035, 'sine', .1); },
  };
  let lastHover = 0;
  const hoverSound = el => el.addEventListener('pointerenter', () => { const n = performance.now(); if (n - lastHover > 120) { lastHover = n; SFX.hover(); } });
  function open() {
    if (opened) return; opened = true;
    document.documentElement.classList.add('guide-open'); window.__duck?.(true); SFX.open(); box.inert = false; box.classList.add('is-open'); btn.setAttribute('aria-expanded', 'true');
    if (!greeted) { greeted = true; say({ a: 'Hello, I’m Nova, Vonnue’s AI assistant. Ask me anything about Vonnue, or pick a question below.' }, true); }
    t0 = performance.now(); if (mode === 'voice') { born = 0; ringRaf = requestAnimationFrame(drawVoice); } else raf = requestAnimationFrame(orb);
    setTimeout(() => (mode === 'voice' ? ringBtn : input).focus({ preventScroll: true }), 80);
  }
  function close() {
    if (!opened) return; opened = false;
    document.documentElement.classList.remove('guide-open'); window.__duck?.(false); SFX.close(); box.classList.remove('is-open'); box.inert = true; btn.setAttribute('aria-expanded', 'false');
    cancelAnimationFrame(raf); cancelAnimationFrame(ringRaf); stopVoice(); btn.focus({ preventScroll: true });
  }
  btn.addEventListener('click', open);
  hoverSound(ringBtn); box.querySelectorAll('.guide__chips button, .guide__mode button').forEach(hoverSound);
  box.querySelector('.guide__close').addEventListener('click', close);
  // while the guide is open the page behind it stays where it is
  for (const type of ['wheel', 'touchmove', 'keydown', 'keyup', 'pointerdown', 'click']) box.addEventListener(type, e => {
    if (type === 'keydown' && e.key === 'Escape') close();
    e.stopPropagation();
  });
  addEventListener('wheel', e => { if (opened && !log.contains(e.target)) e.preventDefault(); }, { capture: true, passive: false });
  addEventListener('keydown', e => { if (opened && !box.contains(e.target)) { e.stopPropagation(); if (e.key === 'Escape') close(); } }, true);

  window.__guide = { voiceName: () => { const v = pickVoice(); return v ? v.name + ' (' + v.lang + ')' : null; }, open, close, ask, answer: localAnswer, mode: setMode, voice: (st, heard, said) => { setV(st); if (heard) heardEl.textContent = heard; if (said) saidEl.innerHTML = '<p class="guide__spoken">' + said + '</p>'; }, reply };
})();
