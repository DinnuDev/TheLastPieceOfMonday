"""End-to-end browser test: menus, story, every level solved through the real game, save/resume,
portrait phone layout with touch controls, and offline start via the service worker.
Run from the project folder: python3 tests/browser_test.py  (writes screenshots to tests/shots/)"""
import http.server, threading, functools, os, sys, json, time
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHOTS = os.path.join(ROOT, 'tests', 'shots'); os.makedirs(SHOTS, exist_ok=True)
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
Handler = functools.partial(Quiet, directory=ROOT)
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8765), Handler)
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = 'http://127.0.0.1:8765/index.html'

fails = []
def check(name, ok, info=''):
    print(('  ok   ' if ok else '  FAIL ') + name + (f'  ({info})' if info and not ok else ''))
    if not ok: fails.append(name)

SOLVE_JS = """async (sol) => {
  const g = window.__game;
  const wait = ms => new Promise(r => setTimeout(r, ms));
  while (g.mode === 'dialogue') { g.dialogue.finish(); await wait(10); }
  for (const c of sol) {
    if (c === '|') g.doRewind(); else g.doStep(c);
    await wait(5);
    while (g.renderer.rewinding) await wait(10);
    if (g.tl.won) break;
  }
  return { won: g.tl.won, tick: g.tl.tick, echoes: g.tl.echoes.length, frag: g.tl.state.fragmentTaken };
}"""

with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    # ---------- desktop ----------
    ctx = b.new_context(viewport={'width': 1280, 'height': 720})
    ctx.set_default_timeout(60000)
    page = ctx.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: m.type == 'error' and 'fonts.g' not in m.text and 'Failed to load resource' not in m.text and errors.append(m.text))
    page.goto(URL); page.wait_for_function('window.__game && window.__game.mode === "menu"', timeout=60000)
    check('3D renderer active', page.evaluate('window.__game.is3D'))
    check('Auto graphics picks Ultra on a computer', page.evaluate('window.__game.renderer.tier && window.__game.renderer.tier.name') == 'ultra')
    # the desktop run uses High so the software renderer stays quick; Ultra is checked in its own context below
    page.evaluate('(()=>{const g=window.__game; g.save.data.settings.quality="high"; g.save.save(true); g.applySettings();})()'); time.sleep(1)
    time.sleep(4); page.screenshot(path=f'{SHOTS}/01-menu-desktop.png')
    check('main menu shows', page.is_visible('#menu'))
    check('continue disabled on a fresh save', page.is_disabled('#m-continue'))

    page.click('#m-new'); time.sleep(0.5)
    check('intro story plays on new game', page.evaluate('window.__game.mode') == 'dialogue')
    page.screenshot(path=f'{SHOTS}/02-intro-vignette.png')
    page.keyboard.press('Enter'); page.keyboard.press('Enter')
    for _ in range(12):
        if page.evaluate('window.__game.mode') != 'dialogue': break
        page.keyboard.press('Escape'); time.sleep(0.1)
    time.sleep(0.4)
    check('level 1 is playable after the intro', page.evaluate('window.__game.mode') == 'play', page.evaluate('window.__game.mode'))
    page.screenshot(path=f'{SHOTS}/03-level1-desktop.png')
    # real keyboard input moves Eli
    x0 = page.evaluate('window.__game.tl.state.actors.at(-1).x')
    page.keyboard.press('ArrowRight'); time.sleep(0.3)
    check('arrow key moves Eli one tile', page.evaluate('window.__game.tl.state.actors.at(-1).x') == x0 + 1)
    page.keyboard.press('KeyZ'); time.sleep(0.2)
    check('undo key steps back', page.evaluate('window.__game.tl.tick') == 0)

    # play every level through the real game
    page.evaluate('() => { const g = window.__game; g.save.data.settings.reducedMotion = true; g.applySettings(); }')
    sols = json.loads(page.evaluate("""async () => { const m = await import('./src/levels/index.js'); return JSON.stringify(m.ALL_SOLUTIONS); }"""))
    ids = list(sols.keys())
    for i, lid in enumerate(ids):
        page.evaluate(f'window.__game.startLevel("{lid}")'); time.sleep(0.15)
        sol = sols[lid].get('full') or sols[lid]['min']
        r = page.evaluate(SOLVE_JS, sol)
        time.sleep(0.6)
        while page.evaluate('window.__game.mode') == 'dialogue':
            page.evaluate('window.__game.dialogue.finish()'); time.sleep(0.1)
        check(f'{lid} solved in the browser and shows the result card', r['won'] and page.is_visible('#done'), str(r))
        if lid in ('c1-08', 'c2-06', 'c2-10'):
            page.evaluate(f'window.__game.startLevel("{lid}", {{skipStory:true}})'); time.sleep(0.1)
            partial = sol.split('|')
            page.evaluate(SOLVE_JS, '|'.join(partial[:-1]) + ('|' if len(partial) > 1 else '') + partial[-1][:6])
            time.sleep(0.4)
            page.screenshot(path=f'{SHOTS}/04-{lid}-midway.png')
    check('all memory fragments recorded in the save', page.evaluate('window.__game.save.data.fragments.length') == 5)
    ach = page.evaluate('window.__game.save.data.achievements')
    check('both chapter achievements unlocked', 'chapter-1' in ach and 'chapter-2' in ach, str(ach))
    check('first memory orb achievement', 'first-memory' in ach)

    # save and resume a half-finished room across a reload
    page.evaluate('window.__game.startLevel("c2-04", {skipStory:true})')
    page.evaluate(SOLVE_JS, 'LLLLLL|WWWW')
    page.evaluate('window.__game.persistProgress(); window.__game.save.save(true)'); time.sleep(0.5)
    page.reload(); page.wait_for_function('window.__game && window.__game.mode === "menu"')
    check('continue enabled after progress', not page.is_disabled('#m-continue'))
    page.click('#m-continue'); time.sleep(0.4)
    st = page.evaluate('({lvl: window.__game.level, echoes: window.__game.tl.echoes.length, tick: window.__game.tl.tick})')
    check('half-finished room resumes with its echo and tick', st == {'lvl': 'c2-04', 'echoes': 1, 'tick': 4}, str(st))
    page.keyboard.press('KeyO'); time.sleep(.3)
    check('O toggles the overview camera', page.evaluate('window.__game.renderer.zoomLevel') == 0)
    page.keyboard.press('KeyO'); time.sleep(.3)
    check('O toggles back to the close camera', page.evaluate('window.__game.renderer.zoomLevel') == 1)
    page.click('#btn-pause'); time.sleep(0.3); page.screenshot(path=f'{SHOTS}/05-pause.png')
    page.click('#p-map'); time.sleep(0.4); page.screenshot(path=f'{SHOTS}/06-map-desktop.png')
    check('map lists ten rooms', page.locator('#chapter-body .node').count() == 10)
    page.keyboard.press('Escape'); time.sleep(0.2)
    page.click('#p-settings'); time.sleep(0.3); page.screenshot(path=f'{SHOTS}/07-settings.png')
    check('no script errors on desktop', not errors, '; '.join(errors[:3]))

    # offline: wait for the service worker to precache everything, go offline, reload
    try:
        page.evaluate('navigator.serviceWorker.ready.then(() => true)')
        page.reload(); page.wait_for_function('window.__game && window.__game.mode === "menu" && !!navigator.serviceWorker.controller', timeout=90000); time.sleep(1)
        ctx.set_offline(True)
        page.reload(); page.wait_for_function('window.__game && window.__game.mode === "menu"', timeout=60000)
        page.click('#m-continue'); time.sleep(1)
        check('game starts and plays offline after first visit', page.evaluate('window.__game.mode') in ('play', 'dialogue'))
        check('3D textures come from the offline cache', page.evaluate("caches.keys().then(ks => caches.open(ks.find(k => k.startsWith('tlpom-')))).then(c => c.match('./assets/textures/brick_albedo.jpg')).then(r => !!r)"))
        ctx.set_offline(False)
        # auto-update: publish a new service worker version and check the app swaps to it on its own
        page.evaluate('window.__game.toMenu()')
        swp = os.path.join(ROOT, 'sw.js'); orig = open(swp).read()
        open(swp, 'w').write(orig.replace("const VERSION = 'tlpom-", "const VERSION = 'tlpom-test"))
        try:
            page.evaluate('window.__marker = 1; navigator.serviceWorker.getRegistration().then(r => r.update())')
            page.wait_for_function('!window.__marker && window.__game && window.__game.mode === "menu"', timeout=90000, polling=500)
            keys = page.evaluate('caches.keys()')
            check('installed app picks up a new version and reloads into it', any(k.startswith('tlpom-test') for k in keys), str(keys))
        finally:
            open(swp, 'w').write(orig)
    except Exception as e:
        check('offline start and auto-update', False, str(e)[:300])
    ctx.close()

    # ---------- Ultra detail ----------
    ctx = b.new_context(viewport={'width': 1280, 'height': 720})
    page = ctx.new_page(); uerr = []
    page.on('pageerror', lambda e: uerr.append(str(e)))
    page.goto(URL); page.wait_for_function('window.__game && window.__game.mode === "menu"', timeout=60000)
    check('Ultra: Auto graphics picks Ultra on a computer', page.evaluate('window.__game.renderer.tier && window.__game.renderer.tier.name') == 'ultra')
    page.evaluate('(()=>{const g=window.__game; g.startLevel("c1-07",{skipStory:true});})()'); time.sleep(6)
    rel = page.evaluate('(()=>{let n=0,r=0,ao=!!window.__game.renderer.post?.ao; window.__game.renderer.scene.traverse(o=>{ if(o.geometry&&o.geometry.attributes.taper){n++; if(o.geometry.userData.relief) r++;} }); return [n,r,ao]})()')
    check('Ultra: walls and floors are subdivided and get surface relief, with ambient occlusion on Ultra', rel[0] > 0 and rel[1] > 0 and rel[2], rel)
    page.screenshot(path=f'{SHOTS}/00-ultra-street.png')
    # the rest runs on High to keep the software renderer quick
    # out of sight: the room pauses and the sound stops; back in view the sound returns and the pause menu waits
    hid = page.evaluate('''(async()=>{const g=window.__game; g.audio.unlock(); g.startLevel("c1-09",{skipStory:true}); g.closeRules&&g.closeRules();
      const set=v=>{Object.defineProperty(document,"hidden",{configurable:true,get:()=>v}); document.dispatchEvent(new Event("visibilitychange"));};
      set(true); await new Promise(r=>setTimeout(r,300)); const a=[g.mode, g.audio.ctx&&g.audio.ctx.state];
      set(false); await new Promise(r=>setTimeout(r,300)); a.push(g.mode, g.audio.ctx&&g.audio.ctx.state); return a})()''')
    check('hiding the game pauses the room and silences the music', hid[0] == 'pause' and hid[1] == 'suspended', hid)
    check('coming back restores the sound and keeps the room paused', hid[2] == 'pause' and hid[3] == 'running', hid)
    tb = page.evaluate('(()=>{const r=document.getElementById("tbar").getBoundingClientRect(); return [r.left, r.top, r.right, innerWidth, innerHeight]})()')
    check('timeline sits small in the top-right corner', tb[1] < 140 and tb[2] > tb[3] - 40 and tb[2] - tb[0] < 260, tb)
    bump = page.evaluate('''(()=>{const g=window.__game; g.mode="play"; g.screens.hideAll(); g.startLevel("c1-09",{skipStory:true}); g.closeRules&&g.closeRules();
      for (const c of "RRRUU") g.doStep(c); const t=g.tl.tick; g.doStep("U"); g.doStep("U"); g.doStep("L"); return [t, g.tl.tick, g.tl.state.actors.at(-1).y]})()''')
    check('climbing past the top of a ladder bumps without using up time', bump[0] == bump[1] - 1 and bump[2] == 1, bump)
    check('Ultra: no script errors', not uerr, uerr[:2])
    ctx.close()

    # ---------- portrait phone ----------
    for name, vp in [('portrait-390x844', {'width': 390, 'height': 844}), ('landscape-844x390', {'width': 844, 'height': 390}), ('small-320x568', {'width': 320, 'height': 568})]:
        ctx = b.new_context(viewport=vp, has_touch=True, is_mobile=True, device_scale_factor=2)
        page = ctx.new_page(); errs = []
        page.on('pageerror', lambda e: errs.append(str(e)))
        page.goto(URL); page.wait_for_function('window.__game && window.__game.mode === "menu"', timeout=60000)
        time.sleep(3); page.screenshot(path=f'{SHOTS}/10-{name}-menu.png')
        page.evaluate('window.__game.startLevel("c1-10", {skipStory:true})'); time.sleep(2)
        check(f'{name}: touch pad visible during play', page.is_visible('#pad'))
        # tap the on-screen Right button and confirm Eli moves
        x0 = page.evaluate('window.__game.tl.state.actors.at(-1).x')
        page.tap('#pad [data-act=R]'); time.sleep(0.3)
        check(f'{name}: tapping Right moves Eli', page.evaluate('window.__game.tl.state.actors.at(-1).x') == x0 + 1)
        # player must stay inside the visible stage
        time.sleep(1.5)
        vis = page.evaluate("""() => { const g = window.__game, r = g.renderer, p = g.tl.state.actors.at(-1);
          const s = r.tileScreen(p.x, p.y); return { sx: s.x, sy: s.y, w: r.W, h: r.H, tile: s.tile, landscape: r.W > r.H, rotated: document.body.classList.contains('rotated') }; }""")
        check(f'{name}: Eli on screen and tiles at least 28px', 0 < vis['sx'] < vis['w'] and 0 < vis['sy'] < vis['h'] and vis['tile'] >= 28, str(vis))
        check(f'{name}: game is laid out in landscape', vis['landscape'], str(vis))
        if vp['height'] > vp['width']: check(f'{name}: upright phone gets the rotated landscape layout, no prompt', vis['rotated'])
        page.screenshot(path=f'{SHOTS}/11-{name}-play.png')
        check(f'{name}: Use button hidden when there is nothing to use', page.evaluate("document.querySelector('#pad [data-act=I]').classList.contains('off')"))
        page.evaluate('window.__game.startLevel("c1-08")'); time.sleep(0.4)
        page.screenshot(path=f'{SHOTS}/12-{name}-dialogue.png')
        check(f'{name}: no page scroll', page.evaluate('document.scrollingElement.scrollHeight <= innerHeight + 1'))
        check(f'{name}: no script errors', not errs, '; '.join(errs[:3]))
        ctx.close()
    b.close()

srv.shutdown()
print(f"\n{'ALL BROWSER CHECKS PASSED' if not fails else str(len(fails)) + ' FAILED: ' + ', '.join(fails)}")
sys.exit(1 if fails else 0)
