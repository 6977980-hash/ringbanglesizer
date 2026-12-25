/* Ring Bangle Sizer – vanilla JS, no dependencies.
 * Data (RBS_DATA.rings / RBS_DATA.bangles) is injected by functions.php.
 */
(function () {
	'use strict';

	var CARD_MM = 85.6;                 // ISO/IEC 7810 ID-1 width
	var CARD_SHORT_MM = 53.98;          // ISO/IEC 7810 ID-1 height
	var CARD_RADIUS_MM = 3.18;          // ISO/IEC 7810 ID-1 corner radius
	// CSS px per mm if never calibrated. Desktop monitors are close to 96 CSS px/inch (~3.78);
	// phones are much denser (most are 5.8–6.4 CSS px/mm), so a narrow screen starts at 6.
	var NARROW = Math.min(window.innerWidth || 1024, (window.screen && window.screen.width) || 1024) < 600;
	var DEFAULT_PPM = NARROW ? 6 : 96 / 25.4;
	var STORE_KEY = 'rbs_ppm_v1';
	var MM_IN = 25.4;

	var data = window.RBS_DATA || { rings: [], bangles: [] };
	data.uk = data.uk || [];

	function $(sel, root) { return (root || document).querySelector(sel); }
	function el(tag, attrs, html) {
		var e = document.createElement(tag);
		if (attrs) { Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); }); }
		if (html !== undefined) { e.innerHTML = html; }
		return e;
	}
	function fmt(n, d) { return Number(n).toFixed(d === undefined ? 1 : d); }
	function store(key, val) { try { localStorage.setItem(key, val); } catch (e) {} }
	function load(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }

	/* ------------------------------------------------------------ state */

	var ppm = parseFloat(load(STORE_KEY)) || 0;   // 0 = not calibrated
	var calibrated = ppm > 0;
	if (!calibrated) { ppm = DEFAULT_PPM; }

	/* Zoom. Calibration is in CSS px per mm, and browser zoom (Ctrl +/−, or a
	 * phone's page-zoom setting) changes how big a CSS px is: devicePixelRatio
	 * moves with it while the screen's real pixels stay the same. So the
	 * devicePixelRatio at calibration is stored and the scale corrected for
	 * any change since. Pinch-zoom does not change CSS px; it only magnifies
	 * the view (visualViewport.scale), so it is blocked on the drawing areas
	 * and, if it happens anyway, the drawings are hidden behind a warning. */
	var DPR_KEY = 'rbs_dpr_v1';
	var dpr = window.devicePixelRatio || 1;
	var savedDpr = parseFloat(load(DPR_KEY)) || 0;
	if (calibrated && savedDpr && Math.abs(savedDpr - dpr) > 0.01) {
		ppm = ppm * savedDpr / dpr;
	}
	var scaleListeners = [];
	function onScale(fn) { scaleListeners.push(fn); }
	function checkZoom() {
		var now = window.devicePixelRatio || 1;
		if (Math.abs(now - dpr) > 0.01) {
			if (calibrated) { ppm = ppm * dpr / now; }
			dpr = now;
			scaleListeners.forEach(function (fn) { fn(); });
		}
		var pinched = !!(window.visualViewport && window.visualViewport.scale > 1.02);
		document.querySelectorAll('.rbs').forEach(function (r) { r.classList.toggle('rbs-zoomed', pinched); });
	}
	window.addEventListener('resize', checkZoom);
	if (window.visualViewport) { window.visualViewport.addEventListener('resize', checkZoom); }

	/* ----------------------------------------------------------- helpers */

	// Which ring system to show first, guessed from the browser language/region.
	var SYSTEM_KEY = 'rbs_system_v1';
	var SAVED_KEY = 'rbs_my_size_v1';
	function guessSystem() {
		var langs = (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || 'en-US']).join(',').toLowerCase();
		if (/-(gb|au|nz|ie|za)\b/.test(langs)) { return 'uk'; }
		if (/-(in|pk|bd|lk|np)\b|\b(hi|ur|bn|ta|te|mr|gu|pa|kn|ml)\b/.test(langs)) { return 'in'; }
		if (/^(de|fr|es|it|nl|pt|pl|sv|da|fi|nb|no|cs|el|hu|ro|tr)\b/.test(langs)) { return 'eu'; }
		return 'us';
	}
	var ringSystem = load(SYSTEM_KEY) || guessSystem();
	var SYSTEMS = { us: 'US', uk: 'UK', eu: 'EU', in: 'India' };
	function ringIn(r, sys) {
		return sys === 'uk' ? 'UK ' + r.uk : (sys === 'eu' ? 'EU ' + r.eu : (sys === 'in' ? 'India ' + r.india : 'US ' + r.us));
	}

	function setStep(root, n) {
		var steps = root && root.parentNode ? $('.rbs-steps', root.parentNode) : null;
		if (!steps) { return; }
		steps.querySelectorAll('li').forEach(function (li, i) {
			li.className = i + 1 < n ? 'done' : (i + 1 === n ? 'current' : '');
			if (i + 1 === n) { li.setAttribute('aria-current', 'step'); } else { li.removeAttribute('aria-current'); }
		});
	}

	// Saved sizes for several people ("Me", "Ammi" …), kept on this device only.
	var PEOPLE_KEY = 'rbs_people_v1';
	function people() {
		var list;
		try { list = JSON.parse(load(PEOPLE_KEY) || 'null'); } catch (e) { list = null; }
		if (!list) {
			list = [];
			var old;
			try { old = JSON.parse(load(SAVED_KEY) || 'null'); } catch (e) { old = null; }
			if (old && old.kind && old.label) { list.push({ name: 'Me', kind: old.kind, label: old.label, date: old.date }); }
		}
		return list;
	}
	// Rings can be saved per finger ("L-ring" = left ring finger), so one person
	// can keep a size for each finger. Older entries simply have no finger.
	var FINGERS = ['thumb', 'index', 'middle', 'ring', 'little'];
	function fingerText(f, short) {
		var m = /^([LR])-(\w+)$/.exec(f || '');
		if (!m || FINGERS.indexOf(m[2]) < 0) { return ''; }
		if (short) { return m[1] + ' ' + m[2]; }
		return (m[1] === 'L' ? 'Left ' : 'Right ') + m[2] + (m[2] === 'thumb' ? '' : ' finger');
	}
	function fingerSelect(sel) {
		var o = '<option value="">Any finger</option>';
		[['L', 'Left hand'], ['R', 'Right hand']].forEach(function (h) {
			o += '<optgroup label="' + h[1] + '">' + FINGERS.map(function (f) {
				var v = h[0] + '-' + f;
				return '<option value="' + v + '"' + (v === sel ? ' selected' : '') + '>' + fingerText(v) + '</option>';
			}).join('') + '</optgroup>';
		});
		return o;
	}
	// "Me · L ring" for chips and lists.
	function personTag(x) { return x.name + (x.finger ? ' · ' + fingerText(x.finger, true) : ''); }
	function savePerson(name, kind, label, finger) {
		name = String(name || '').trim().slice(0, 24) || 'Me';
		finger = kind === 'ring' && fingerText(finger) ? finger : '';
		var list = people().filter(function (x) { return !(x.kind === kind && x.name.toLowerCase() === name.toLowerCase() && (x.finger || '') === finger); });
		var entry = { name: name, kind: kind, label: label, date: new Date().toISOString().slice(0, 10) };
		if (finger) { entry.finger = finger; }
		list.push(entry);
		// Same person together (in order of first save), fingers in hand order (left thumb … right little).
		var first = {};
		list.forEach(function (x, i) { var k = x.kind + '|' + x.name.toLowerCase(); if (!(k in first)) { first[k] = i; } });
		var rank = function (x) { return x.finger ? (x.finger[0] === 'L' ? 0 : 5) + FINGERS.indexOf(x.finger.slice(2)) : -1; };
		list = list.map(function (x, i) { return { x: x, g: first[x.kind + '|' + x.name.toLowerCase()], f: rank(x), i: i }; })
			.sort(function (a, b) { return a.g - b.g || a.f - b.f || a.i - b.i; })
			.map(function (o) { return o.x; });
		store(PEOPLE_KEY, JSON.stringify(list));
		return name;
	}
	function removePerson(name, kind, finger) {
		store(PEOPLE_KEY, JSON.stringify(people().filter(function (x) { return !(x.kind === kind && x.name === name && (x.finger || '') === (finger || '')); })));
	}
	function escHtml(t) {
		return String(t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
	}
	function ringByLabel(label) {
		for (var i = 0; i < data.rings.length; i++) { if ('US ' + data.rings[i].us === label) { return data.rings[i]; } }
		return null;
	}
	function bangleByLabel(label) {
		for (var i = 0; i < data.bangles.length; i++) { if ('Size ' + data.bangles[i].label === label) { return data.bangles[i]; } }
		return null;
	}

	// Save / share / chart buttons under a result.
	var lastName = 'Me';
	var lastFinger = '';
	// ready: false while the tool still shows its starting size, which is nobody's result yet.
	function resultActions(kind, label, shareText, ready) {
		// Absolute links: inside the embeddable widget a relative link would point at the host site.
		var home = data.home || '';
		var chart = home + (kind === 'bangle' ? '/bangle-size-chart/' : '/ring-size-chart/');
		var chartLink = '<a class="rbs-chart-link" href="' + chart + '">Full size chart →</a>';
		var gift = '<p class="rbs-gift"><a href="' + home + '/blog/find-ring-size-secretly/">Sizing someone else for a surprise? Find their size secretly →</a></p>';
		if (!ready) {
			return '<div class="rbs-actions"><button type="button" class="rbs-btn secondary rbs-confirm">Yes, this is my size</button>' + chartLink + '</div>' + gift;
		}
		return '<div class="rbs-save-row">' +
			'<label class="rbs-name-label">Whose size? <input type="text" class="rbs-name" maxlength="24" value="' + escHtml(lastName) + '" autocomplete="off"></label>' +
			(kind === 'ring' ? '<label class="rbs-name-label">Which finger? <select class="rbs-finger">' + fingerSelect(lastFinger) + '</select></label>' : '') +
			'<button type="button" class="rbs-btn rbs-save" data-kind="' + kind + '" data-label="' + label + '">Save</button>' +
			'</div>' +
			'<div class="rbs-actions">' +
			'<button type="button" class="rbs-btn secondary rbs-card-btn">Size card</button>' +
			'<button type="button" class="rbs-btn secondary rbs-share" data-text="' + shareText.replace(/"/g, '&quot;') + '">Share</button>' +
			chartLink +
			'</div>' + gift;
	}
	// onSaved(): called after a save so the panel can refresh its saved-size chips.
	// card: { kind, title, big, rows: [[k, v]…] } for the downloadable size card.
	function wireActions(box, onSaved, card) {
		var save = $('.rbs-save', box);
		var nameIn = $('.rbs-name', box);
		var fingerIn = $('.rbs-finger', box);
		if (nameIn) { nameIn.addEventListener('input', function () { lastName = nameIn.value; }); }
		if (fingerIn) {
			fingerIn.addEventListener('change', function () {
				lastFinger = fingerIn.value;
				if (save) { save.textContent = 'Save'; }
			});
		}
		if (save) {
			save.addEventListener('click', function () {
				trackAction('save', save.getAttribute('data-kind'));
				var who = savePerson(nameIn ? nameIn.value : 'Me', save.getAttribute('data-kind'), save.getAttribute('data-label'), fingerIn ? fingerIn.value : '');
				save.textContent = 'Saved ✓';
				if (onSaved) { onSaved(who); }
			});
		}
		var yes = $('.rbs-confirm', box);
		if (yes) {
			yes.addEventListener('click', function () {
				card.confirm();
				var next = $('.rbs-save', box);
				if (next) { next.focus(); } // the button is gone, keep keyboard users in place
			});
		}
		var cardBtn = $('.rbs-card-btn', box);
		if (cardBtn && card) {
			cardBtn.addEventListener('click', function () {
				trackAction('card', card.kind);
				var f = fingerIn ? fingerText(fingerIn.value) : '';
				sizeCard(f ? { kind: card.kind, title: card.title, big: card.big, rows: [['Finger', f]].concat(card.rows) } : card, nameIn ? nameIn.value : '');
			});
		}
		var share = $('.rbs-share', box);
		if (share) {
			share.addEventListener('click', function () {
				var text = share.getAttribute('data-text');
				if (card) { trackAction('share', card.kind); }
				// Inside the widget the address is the bare /embed/ page, so share the full tool instead.
				var url = /^\/embed\//.test(location.pathname) ? siteHome() + (card && card.kind === 'bangle' ? '/bangle-size-calculator/' : '/') : location.origin + location.pathname;
				if (navigator.share) {
					navigator.share({ title: document.title, text: text, url: url }).catch(function () {});
				} else {
					window.open('https://wa.me/?text=' + encodeURIComponent(text + ' ' + url), '_blank', 'noopener');
				}
			});
		}
	}

	/* Analytics. Anonymous events for Google Analytics: the size a visitor
	 * settled on, how it was measured and whether the screen was calibrated,
	 * plus which result buttons were used. Used for aggregate size statistics.
	 * Names typed in the tool are never sent. The GA4 Google tag is loaded by
	 * Tag Manager, and it reads gtag-style commands from the dataLayer, so no
	 * extra GTM tag is needed. Without GA (blocked, embed) this does nothing. */
	function track(ev, params) {
		try {
			window.dataLayer = window.dataLayer || [];
			(function () { window.dataLayer.push(arguments); })('event', ev, params || {});
		} catch (e) {}
	}
	// A result counts once the visitor has stopped changing it for a few seconds.
	// Each tool has its own timer, and cancel() stops it when the result is cleared or the tool is closed.
	var lastTracked = {};
	function resultTracker(kind) {
		var timer = null;
		return {
			cancel: function () { clearTimeout(timer); },
			// cal: 'yes' / 'no' for on-screen matching, 'n/a' for typed measurements.
			// Only the size on the chart is sent, never the measurement itself.
			result: function (size, method, cal) {
				clearTimeout(timer);
				timer = setTimeout(function () {
					if (lastTracked[kind] === size) { return; }
					lastTracked[kind] = size;
					track('rbs_size_result', { rbs_kind: kind, rbs_size: size, rbs_method: method, rbs_calibrated: cal });
				}, 6000);
			}
		};
	}
	function trackAction(action, kind) { track('rbs_size_action', { rbs_action: action, rbs_kind: kind }); }

	/* "Ask for a size": someone buying for another person sends a link on
	 * WhatsApp; the page opened from it (/#ask=Name) greets the receiver and
	 * offers a button to send the size straight back. The name sits after the
	 * "#", which browsers never send to the server. Older links used ?ask=Name.
	 * A small script in <head> (inc/site.php, runs before Tag Manager) moves
	 * either form into sessionStorage (rbs_ask_landing_name) and takes it out
	 * of the address bar, so the name never reaches Google Analytics. */
	function cleanName(n) { return String(n).replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24); }
	var ASK_LANDING_KEY = 'rbs_ask_landing_name';
	function askFrom(str, re) {
		var m = re.exec(str || '');
		if (!m) { return ''; }
		try { return cleanName(decodeURIComponent(m[1].replace(/\+/g, ' '))); } catch (e) { return ''; }
	}
	var askName = (function () {
		var n = askFrom(location.hash, /[#&]ask=([^&]*)/);
		if (n) { return n; }
		try { n = cleanName(sessionStorage.getItem(ASK_LANDING_KEY) || ''); } catch (e) { n = ''; }
		if (n) { return n; }
		return askFrom(location.search, /[?&]ask=([^&#]*)/);
	})();
	var ASK_NAME_KEY = 'rbs_ask_name_v1';
	function siteHome() { return data.home || location.origin; }
	function askUrl(kind, name) {
		return siteHome() + (kind === 'bangle' ? '/bangle-size-calculator/' : '/') + '#ask=' + encodeURIComponent(name);
	}
	function openWhatsApp(text) {
		window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener');
	}
	// Under a result when the page was opened from an ask link.
	// measured: false while the result still shows the starting size, so nobody sends a size they never measured.
	function sendBackButton(kind, sizeText, measured) {
		if (!askName) { return ''; }
		if (!measured) {
			return '<p class="rbs-sendback rbs-muted">Match your ' + kind + ' (or enter its size) first. The button to send your size to ' + escHtml(askName) + ' appears here.</p>';
		}
		var text = sizeText + ' Measured free on ' + siteHome() + '/';
		return '<div class="rbs-sendback"><button type="button" class="rbs-btn rbs-send-back" data-kind="' + kind + '" data-text="' + escHtml(text) + '">' +
			'Send my size to ' + escHtml(askName) + ' on WhatsApp</button></div>';
	}
	function wireSendBack(box) {
		var b = $('.rbs-send-back', box);
		if (!b) { return; }
		b.addEventListener('click', function () {
			trackAction('send_back', b.getAttribute('data-kind'));
			openWhatsApp(b.getAttribute('data-text'));
		});
	}
	// Box under the result: build an ask link for someone else (drawn once per panel).
	function askBox(kind) {
		var what = kind === 'bangle' ? 'bangle' : 'ring';
		var id = uid('ask');
		var b = el('details', { 'class': 'rbs-ask' });
		b.innerHTML =
			'<summary>Buying for someone else? Ask for their ' + what + ' size on WhatsApp</summary>' +
			'<p class="rbs-muted">They get a link, measure on their own phone in about 2 minutes and send their size straight back to you. No sign-up for either of you.</p>' +
			'<div class="rbs-field"><label for="' + id + '">Your name (shown to them)</label><input type="text" class="rbs-ask-name" id="' + id + '" maxlength="24" autocomplete="given-name"></div>' +
			'<div class="rbs-actions"><button type="button" class="rbs-btn rbs-ask-wa">Send on WhatsApp</button>' +
			'<button type="button" class="rbs-btn secondary rbs-ask-copy">Copy link</button></div>' +
			'<p class="rbs-ask-out rbs-hidden"><input type="text" class="rbs-ask-link" readonly aria-label="Your ask link"> <span class="rbs-ask-msg" role="status"></span></p>';
		var nameIn = $('.rbs-ask-name', b);
		nameIn.value = load(ASK_NAME_KEY) || '';
		var out = $('.rbs-ask-out', b), linkIn = $('.rbs-ask-link', b), msg = $('.rbs-ask-msg', b);
		function link() {
			var n = cleanName(nameIn.value);
			if (!n) {
				msg.textContent = 'Type your name first so they know who is asking.';
				out.classList.remove('rbs-hidden');
				linkIn.classList.add('rbs-hidden');
				nameIn.focus();
				return '';
			}
			store(ASK_NAME_KEY, n);
			var u = askUrl(kind, n);
			linkIn.value = u;
			linkIn.classList.remove('rbs-hidden');
			out.classList.remove('rbs-hidden');
			msg.textContent = '';
			return u;
		}
		$('.rbs-ask-wa', b).addEventListener('click', function () {
			var u = link();
			if (!u) { return; }
			var n = cleanName(nameIn.value);
			trackAction('ask_create', kind);
			openWhatsApp('Hi, it\'s ' + n + '! What is your ' + what + ' size? You can measure it free on your phone in about 2 minutes here, then tap the button at the end to send it back to me: ' + u);
		});
		$('.rbs-ask-copy', b).addEventListener('click', function () {
			var u = link();
			if (!u) { return; }
			trackAction('ask_copy', kind);
			function done() { msg.textContent = 'Link copied.'; }
			if (navigator.clipboard && navigator.clipboard.writeText) {
				navigator.clipboard.writeText(u).then(done, function () { linkIn.select(); msg.textContent = 'Select the link and copy it.'; });
			} else {
				linkIn.select();
				try { document.execCommand('copy'); done(); } catch (e) { msg.textContent = 'Select the link and copy it.'; }
			}
		});
		return b;
	}

	// Small drawing: a card held against a phone (upright) or a laptop screen.
	function cardArt(upright) {
		return upright
			? '<svg class="rbs-art" width="56" height="72" viewBox="0 0 56 72" aria-hidden="true"><rect x="8" y="2" width="40" height="68" rx="7" fill="#fff" stroke="#9ca3af" stroke-width="2"/><rect x="15" y="14" width="26" height="42" rx="3" fill="#fde68a" stroke="#b45309" stroke-width="1.5"/><rect x="18" y="18" width="6" height="5" rx="1" fill="#b45309"/><path d="M15 14v42" stroke="#1d4ed8" stroke-width="2" stroke-dasharray="3 2"/><path d="M41 14v42" stroke="#1d4ed8" stroke-width="2" stroke-dasharray="3 2"/></svg>'
			: '<svg class="rbs-art" width="72" height="56" viewBox="0 0 72 56" aria-hidden="true"><rect x="2" y="4" width="68" height="44" rx="4" fill="#fff" stroke="#9ca3af" stroke-width="2"/><rect x="16" y="13" width="40" height="26" rx="3" fill="#fde68a" stroke="#b45309" stroke-width="1.5"/><rect x="20" y="17" width="7" height="5" rx="1" fill="#b45309"/><path d="M16 13v26M56 13v26" stroke="#1d4ed8" stroke-width="2" stroke-dasharray="3 2"/><path d="M26 52h20" stroke="#9ca3af" stroke-width="2"/></svg>';
	}

	function savedLine() {
		return '<div class="rbs-saved" aria-live="polite"></div>';
	}
	// Saved sizes as chips: tap a name to show that size, × to forget it.
	// find(label) returns the slider index or -1; go(i) moves the slider there.
	function wireSaved(panel, kind, find, go) {
		var box = $('.rbs-saved', panel);
		function paint() {
			var list = people().filter(function (x) { return x.kind === kind; });
			if (!list.length) { box.innerHTML = ''; return; }
			box.innerHTML = '<span class="rbs-saved-t">Saved sizes:</span> ' + list.map(function (x) {
				return '<span class="rbs-chip"><button type="button" class="rbs-chip-show" data-label="' + escHtml(x.label) + '">' + escHtml(personTag(x)) + ' · ' + escHtml(x.label.replace('Size ', '')) + '</button>' +
					'<button type="button" class="rbs-chip-x" data-name="' + escHtml(x.name) + '" data-finger="' + escHtml(x.finger || '') + '" aria-label="Forget ' + escHtml(personTag(x)) + '">×</button></span>';
			}).join(' ');
			box.querySelectorAll('.rbs-chip-show').forEach(function (b) {
				b.addEventListener('click', function () {
					var i = find(b.getAttribute('data-label'));
					if (i >= 0) { go(i); }
				});
			});
			box.querySelectorAll('.rbs-chip-x').forEach(function (b) {
				b.addEventListener('click', function () { removePerson(b.getAttribute('data-name'), kind, b.getAttribute('data-finger')); paint(); });
			});
		}
		paint();
		return paint;
	}

	/* Size card: a 1080×1350 PNG drawn on a canvas, shared as a file where the
	 * phone allows it (WhatsApp etc.), otherwise downloaded. */
	function sizeCard(card, name) {
		var W = 1080, H = 1350;
		var c = document.createElement('canvas');
		c.width = W; c.height = H;
		var g = c.getContext('2d');
		if (!g) { return; }
		var F = '-apple-system, "Segoe UI", Roboto, Arial, sans-serif';
		var grd = g.createLinearGradient(0, 0, 0, H);
		grd.addColorStop(0, '#eff6ff'); grd.addColorStop(0.5, '#ffffff');
		g.fillStyle = grd; g.fillRect(0, 0, W, H);
		// logo mark
		g.lineWidth = 11;
		g.strokeStyle = '#1d4ed8'; g.beginPath(); g.arc(130, 140, 44, 0, Math.PI * 2); g.stroke();
		g.strokeStyle = '#d4a017'; g.beginPath(); g.arc(176, 148, 28, 0, Math.PI * 2); g.stroke();
		g.fillStyle = '#111827'; g.font = '800 46px ' + F; g.textBaseline = 'middle';
		g.fillText('Ring Bangle', 236, 142);
		g.fillStyle = '#1d4ed8'; g.fillText('Sizer', 236 + g.measureText('Ring Bangle ').width, 142);
		// title + big size
		name = String(name || '').trim();
		var who = !name || name.toLowerCase() === 'me' ? 'My' : name + '\u2019s';
		g.textBaseline = 'alphabetic';
		var head = who + ' ' + card.title, hs = 52;
		g.font = '600 ' + hs + 'px ' + F;
		while (hs > 30 && g.measureText(head).width > W - 180) { hs -= 2; g.font = '600 ' + hs + 'px ' + F; }
		g.fillStyle = card.title.indexOf('approximate') === 0 ? '#92400e' : '#4b5563';
		g.fillText(head, 90, 330);
		g.fillStyle = '#111827'; g.font = '800 ' + (card.big.length > 9 ? 150 : 190) + 'px ' + F;
		g.fillText(card.big, 84, 520);
		// rows
		var y = 640;
		card.rows.forEach(function (r, i) {
			g.fillStyle = i % 2 ? '#ffffff' : '#f3f6fb';
			g.fillRect(84, y - 58, W - 168, 88);
			g.fillStyle = '#4b5563'; g.font = '500 40px ' + F; g.fillText(r[0], 116, y);
			g.fillStyle = '#111827'; g.font = '700 42px ' + F;
			g.fillText(r[1], W - 116 - g.measureText(r[1]).width, y);
			y += 88;
		});
		// footer
		g.fillStyle = '#111827'; g.fillRect(0, H - 170, W, 170);
		g.fillStyle = '#ffffff'; g.font = '600 38px ' + F;
		g.fillText('Measured free on screen at', 90, H - 98);
		g.fillStyle = '#fde68a'; g.font = '800 46px ' + F;
		g.fillText('ringbanglesizer.com', 90, H - 44);
		g.fillStyle = '#9ca3af'; g.font = '500 30px ' + F;
		var d = new Date().toISOString().slice(0, 10);
		g.fillText(d, W - 90 - g.measureText(d).width, H - 44);

		var file = (card.kind === 'bangle' ? 'bangle' : 'ring') + '-size-card.png';
		c.toBlob(function (blob) {
			if (!blob) { return; }
			var f = null;
			try { f = new File([blob], file, { type: 'image/png' }); } catch (e) { f = null; }
			if (f && navigator.canShare && navigator.canShare({ files: [f] }) && navigator.share) {
				navigator.share({ files: [f], title: card.title }).catch(function () {});
				return;
			}
			var a = document.createElement('a');
			a.href = URL.createObjectURL(blob);
			a.download = file;
			document.body.appendChild(a);
			a.click();
			setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
		}, 'image/png');
	}

	/* "Will it fit?": read a size the way shops write it and compare it with
	 * a size measured here. Returns { mm, text } (inner diameter) or null. */
	var UK_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
	function ringMmFromUs(us) {
		var R = data.rings;
		if (us <= R[0].us) { return R[0].mm + (us - R[0].us) * 0.81; }
		for (var i = 1; i < R.length; i++) {
			if (us <= R[i].us) {
				var t = (us - R[i - 1].us) / (R[i].us - R[i - 1].us);
				return R[i - 1].mm + t * (R[i].mm - R[i - 1].mm);
			}
		}
		return R[R.length - 1].mm + (us - R[R.length - 1].us) * 0.81;
	}
	// "6¾" → "6 3/4" so one fraction rule reads both.
	function plainFractions(s) {
		return s.replace(/\s*¼/g, ' 1/4').replace(/\s*½/g, ' 1/2').replace(/\s*¾/g, ' 3/4').replace(/\s+/g, ' ').trim();
	}
	/* Reading a shop size. The whole text has to make sense: a minus sign, an
	 * impossible fraction or left-over words means "could not read", never a
	 * size built from the first number found. */
	var MAX_RING_MM = 26.5, MIN_RING_MM = 11;
	var NUM = '(\\d+(?:\\.\\d+)?(?:\\s+\\d{1,2}\\/\\d{1,2})?|\\d{1,2}\\/\\d{1,2})';
	// "6", "6.5", "6 3/4", "3/4" → number; anything else, or a fraction that is not between 0 and 1 → NaN.
	function readNumber(s) {
		var m = /^(?:(\d+(?:\.\d+)?)(?:\s+|$))?(?:(\d{1,2})\/(\d{1,2}))?$/.exec(s);
		if (!m || (!m[1] && !m[2])) { return NaN; }
		var n = m[1] ? parseFloat(m[1]) : 0;
		if (m[2]) {
			var a = parseInt(m[2], 10), b = parseInt(m[3], 10);
			if (a < 1 || a >= b || /\./.test(m[1] || '')) { return NaN; }
			n += a / b;
		}
		return n;
	}
	// Lower case, plain fractions, decimal comma → dot, words that do not change the size removed.
	function tidySize(raw, words) {
		return plainFractions(String(raw || '').toLowerCase())
			.replace(/[\u2013\u2014\u2212]/g, '-').replace(/[\u201c\u201d\u2033]|''/g, '"').replace(/\u2019/g, "'")
			.replace(/(\d),(\d)/g, '$1.$2')
			.replace(/\s*\/\s*(?=\d)/g, '/').replace(/(\d)\s+\//g, '$1/')
			.replace(words, ' ').replace(/\s+/g, ' ').trim();
	}
	// A minus sign in front of a number. "US-7" and "2-6" are hyphens, not minus signs.
	function hasMinus(s) { return /(^|[\s(])-\s*\d/.test(s.replace(/(\d)\s*-\s*(?=\d)/g, '$1_').replace(/([a-z])\s+-\s+(?=\d)/g, '$1 ')); }
	/* "US 7 (EU 54)", "EU 54 / US 7", "2.6 (60.3 mm)": shops list one size in
	 * several systems. Every part must be readable; the clearest one is used:
	 * millimetres, then a size with a country, then a bare number. Parts more
	 * than `tol` mm apart are different sizes, so the visitor picks one. */
	var RING_TOL = 0.6, BANGLE_TOL = 1.6; // bangle makers vary by 0.5–1 mm and sizes are 3.2 mm apart
	var MEASURE_WORD = /^(?:circumference|circ|around|diameter|dia|across)\.?$/;
	function readParts(s, one, sep, tol) {
		var whole = one(s);
		if (whole) { return whole; }
		var parts = [], lead = '';
		s.split(sep).forEach(function (p) {
			p = p.trim();
			if (!p) { return; }
			// "60 mm (diameter)", "diameter (60 mm)": the word belongs to the number next to it.
			if (MEASURE_WORD.test(p)) {
				if (parts.length) { parts[parts.length - 1] += ' ' + p; } else { lead = p + ' '; }
				return;
			}
			parts.push(lead + p);
			lead = '';
		});
		var best = null, res = [];
		for (var i = 0; i < parts.length; i++) {
			var r = one(parts[i]);
			if (!r) { return null; }
			if (r.range) { return r; }
			res.push(r);
			if (!best || (r.rank || 0) > (best.rank || 0)) { best = r; }
		}
		if (!best || !best.mm) { return best; }
		// Compare every pair, so the order the shop wrote them in does not matter.
		var known = res.filter(function (r) { return r.mm; }).map(function (r) { return r.mm; });
		var clash = Math.max.apply(null, known) - Math.min.apply(null, known) > tol ||
			// "US 7 (9)": a number that could be two sizes has to match as at least one of them.
			res.some(function (r) {
				return r.ask && !r.picks.some(function (p) { var q = one(p[0].toLowerCase()); return q && q.mm && Math.abs(q.mm - best.mm) <= tol; });
			});
		return clash ? askWhich(parts, res) : best;
	}
	function askWhich(parts, res) {
		var seen = {}, picks = [];
		parts.forEach(function (p, i) {
			var typed = p.replace(/\b(?:us|uk|eu|[a-z])\b/g, function (w) { return w.toUpperCase(); });
			if (seen[typed]) { return; }
			seen[typed] = true;
			picks.push([typed, res[i].mm ? res[i].text.replace(/ \(type a country.*$|\. \d\.\d+ is not a standard size.*$/, '') : typed]);
		});
		return { ask: 'These sizes do not match each other, so there is no single answer. Ask the shop which one is right, or pick one to check:', picks: picks };
	}
	function usText(n) {
		n = Math.round(n * 4) / 4; // to a quarter first, so 7.99 reads as 8, not 7
		var w = Math.floor(n), q = (n - w) * 4;
		return 'US ' + w + (['', '¼', '½', '¾'][q] || '');
	}
	function ukByLetter(label) {
		for (var i = 0; i < data.uk.length; i++) { if (data.uk[i].uk === label) { return data.uk[i].mm; } }
		return 0;
	}
	function ringAround(name, n) {
		var circ = n + 40;
		return { mm: circ / Math.PI, text: name + ' ' + n + ' (' + fmt(circ) + ' mm around, ' + fmt(circ / Math.PI) + ' mm across)' };
	}
	// Scale words. Italy, Spain and Switzerland number rings as circumference − 40 mm;
	// Germany often gives the inner diameter in mm; France and the EU the full circumference.
	var COUNTRY = {
		it: 'it|ita|italy|italian|es|spain|spanish|ch|swiss|switzerland',
		de: 'de|ger|german|germany',
		eu: 'eu|iso|fr|france|french|europe|european',
		jp: 'jp|japan|japanese',
		'in': 'india|indian|in|ind|pk|pak|pakistan|pakistani',
		us: 'us|usa|ca|canada|american'
	};
	function countryOf(word) {
		var sys = '';
		Object.keys(COUNTRY).forEach(function (k) { if (new RegExp('^(?:' + COUNTRY[k] + ')$').test(word)) { sys = k; } });
		return sys;
	}
	function parseRing(raw) {
		var s = tidySize(raw, /\b(?:sizes?|rings?|no\.?|approx\.?|about|(?:wo)?men'?s?|ladies|gents)(?![a-z])/g);
		if (!s || hasMinus(s)) { return null; }
		s = s.replace(/\bu\.\s?s\.(?:\s?a\.)?/g, 'us').replace(/\bu\.\s?k\./g, 'uk')
			.replace(/([a-z])-(?=\d)/g, '$1 ').replace(/([a-z])\s+-\s+(?=\d)/g, '$1 ')
			// "US / Canada 7", "India / Pakistan 14": two names for one scale.
			.replace(/\bus\s*\/\s*ca(?:nada)?\b/g, 'us').replace(/\buk\s*\/\s*au(?:s|stralia)?\b(?:\s*\/\s*nz\b)?/g, 'uk')
			.replace(/\beu\s*\/?\s*iso\b/g, 'eu').replace(/\bindia\s*\/\s*pakistan\b/g, 'india')
			.replace(/\bitaly\s*\/\s*spain(?:\s*\/\s*switzerland)?\b/g, 'italy')
			.replace(/\b([a-z]+)(\d)/g, '$1 $2').replace(/(\d)([a-z])/g, '$1 $2').replace(/\s+/g, ' ').trim();
		// "US 7 EU 54": a country name after a complete size starts the next one.
		s = s.replace(new RegExp('^((?:[a-z]+) ' + NUM + '|[a-z]+ [a-z](?: 1\\/2)?) (?=[a-z]+ [\\da-z])', 'g'), '$1 | ');
		return readParts(s, oneRing, /\s*[()\[\]|;,=]\s*|\s*\/\s*(?=[a-z])/, RING_TOL);
	}
	function oneRing(s) {
		// Which way a shop measured, when it says so.
		var circ = /\b(?:circumference|circ|around)\b/.test(s), dia = /\b(?:diameter|dia|across)\b/.test(s);
		s = s.replace(/\b(?:circumference|circ|around|diameter|dia|across|inner|inside|internal)\b\.?/g, ' ').replace(/\s+/g, ' ').trim();
		var m, n;
		function across(v, text) { return { mm: v, text: text || fmt(v) + ' mm inner diameter', rank: 3 }; }
		m = s.match(/^(\d+(?:\.\d+)?)\s*(mm|cm)$/);
		if (m) {
			var v = parseFloat(m[1]) * (m[2] === 'cm' ? 10 : 1);
			if (!circ && v >= 12 && v <= 26) { return across(v); }
			if (!dia && v >= 38 && v <= 82) { return across(v / Math.PI, fmt(v) + ' mm around (' + fmt(v / Math.PI) + ' mm across)'); }
			return { range: true };
		}
		m = s.match(new RegExp('^' + NUM + '\\s*(in|inch|inches|")$'));
		if (m) {
			n = readNumber(m[1]);
			// "14 in" is India 14; a ring is 0.45–1.03 in across or 1.45–3.25 in around.
			if (m[2] !== 'in' || n < 4) {
				if (!circ && n >= 0.45 && n <= 1.03) { return across(n * MM_IN, fmt(n, 2) + ' in across (' + fmt(n * MM_IN) + ' mm)'); }
				if (!dia && n >= 1.45 && n <= 3.25) { return across(n * MM_IN / Math.PI, fmt(n, 2) + ' in around (' + fmt(n * MM_IN / Math.PI) + ' mm across)'); }
				return isNaN(n) ? null : { range: true };
			}
		}
		if (circ || dia) { return null; }
		m = s.match(/^(?:uk\s*)?z\s*\+\s*(\d)$/);
		if (m) { var zd = 21.8 + 0.4 * parseInt(m[1], 10); return { mm: zd, text: 'UK Z+' + m[1] + ' (' + fmt(zd) + ' mm)', rank: 2 }; }
		m = s.match(/^(?:(?:uk|au|aus|nz|ie)\s*)?([a-z])\s*(1\/2)?(?:\s+uk)?$/);
		if (m) {
			var letter = m[1].toUpperCase() + (m[2] ? '½' : '');
			var ud = ukByLetter(letter);
			if (!ud) { // letters outside the chart (A–E): about 0.4 mm a letter from J½ = 15.7 mm
				ud = 15.7 + (UK_LETTERS.indexOf(m[1].toUpperCase()) + (m[2] ? 0.5 : 0) - 9.5) * 0.407;
			}
			return { mm: ud, text: 'UK ' + letter + ' (' + fmt(ud) + ' mm)', rank: 2 };
		}
		m = s.match(new RegExp('^(?:([a-z]+) )?' + NUM + '(?: ([a-z]+))?$'));
		if (!m || (m[1] && m[3])) { return null; }
		var word = m[1] || m[3] || '';
		var sys = countryOf(word);
		if (word && !sys) { return null; }
		n = readNumber(m[2]);
		if (isNaN(n) || n <= 0) { return null; }
		var guess = '';
		if (!sys) {
			var frac = n - Math.floor(n);
			var quarter = Math.abs(frac * 4 - Math.round(frac * 4)) < 1e-6;
			if (n >= 12 && n <= 26 && frac > 0 && (!quarter || n > 15.75)) {
				// "17.3": a decimal that is not a quarter size is a diameter in mm.
				return across(n);
			}
			if (n > 0.45 && n < 1 && !quarter) { return across(n * MM_IN, fmt(n, 2) + ' in across (' + fmt(n * MM_IN) + ' mm)'); }
			// A bare number is read in the system the visitor picked in the result, then by its range.
			// A whole 8–16 is a real US size and a real India/Pakistan size (US 14 = 23.0 mm,
			// India 14 = 17.2 mm), so unless the visitor reads India sizes, ask which one it is.
			if (ringSystem !== 'in' && ringSystem !== 'eu' && frac === 0 && n >= 8 && n <= 16) {
				return {
					ask: 'Is that US ' + n + ' (' + fmt(ringMmFromUs(n)) + ' mm) or India/Pakistan ' + n + ' (' + fmt((n + 40) / Math.PI) + ' mm)?',
					picks: [['US ' + n, 'US ' + n], ['India ' + n, 'India / Pakistan ' + n]]
				};
			}
			if (ringSystem === 'in' && frac === 0 && n <= 40) { sys = 'in'; }
			else if (ringSystem === 'eu' && frac === 0 && n <= 35) { sys = 'it'; }
			else { sys = n <= 16 ? 'us' : (n < 38 ? 'in' : 'eu'); }
			guess = ' (type a country, e.g. "US 7" or "EU 54", if that is wrong)';
		}
		var res;
		if (sys === 'eu' && n < 38) {
			// EU / ISO / French sizes are the circumference in mm (about 41–76), so "EU 14" is another scale.
			var picks = [['IT ' + n, 'Italy / Spain / Switzerland ' + n]];
			if (n >= 12 && n <= 26) { picks.push([n + ' mm', n + ' mm diameter']); }
			return { ask: 'EU sizes run from about 41 to 76, so ' + n + ' is not an EU size. Which one did the shop mean?', picks: picks };
		}
		if (sys === 'it' || sys === 'eu') {
			// Italian / Spanish / Swiss numbers run 1–35; a number from 38 up is the full circumference.
			res = n < 38 ? ringAround('Italy / Spain / Switzerland', n) : { mm: n / Math.PI, text: 'EU ' + n + ' (' + fmt(n) + ' mm around, ' + fmt(n / Math.PI) + ' mm across)' };
		}
		else if (sys === 'de') {
			if (n >= 14 && n <= 25) { res = { mm: n, text: 'German ' + n + ' (' + fmt(n) + ' mm inner diameter)' }; }
			else if (n >= 38 && n <= 82) { res = { mm: n / Math.PI, text: 'German ' + n + ' (' + fmt(n) + ' mm around, ' + fmt(n / Math.PI) + ' mm across)' }; }
			else { return { range: true }; }
		}
		else if (sys === 'jp') { var jd = 13 + (n - 1) / 3; res = { mm: jd, text: 'Japan ' + n + ' (' + fmt(jd) + ' mm)' }; }
		else if (sys === 'in') { res = ringAround('India', n); }
		else { var usd = ringMmFromUs(n); res = { mm: usd, text: usText(n) + ' (' + fmt(usd) + ' mm)' }; }
		if (res.mm < MIN_RING_MM || res.mm > MAX_RING_MM) { return { range: true }; }
		res.text += guess;
		res.rank = guess ? 1 : 2;
		return res;
	}
	function parseBangle(raw) {
		var s = String(raw || '').replace(/⅛/g, ' 1/8').replace(/⅜/g, ' 3/8').replace(/⅝/g, ' 5/8').replace(/⅞/g, ' 7/8');
		s = tidySize(s, /\b(?:sizes?|bangles?|kadas?|kangans?|chud[ai]s?|churas?|choodas?|chooris?|sets?|no\.?|approx\.?|about|inner|inside|internal)(?![a-z])/g);
		if (!s || hasMinus(s)) { return null; }
		return readParts(s, oneBangle, /\s*[()\[\]|;,=]\s*|\s*\/\s*(?=\d+(?:\.\d+)?\s*(?:mm|cm)\b)/, BANGLE_TOL);
	}
	function oneBangle(s) {
		// Which way a shop measured, when it says so.
		var circ = /\b(?:circumference|circ|around)\b/.test(s), dia = /\b(?:diameter|dia|across)\b/.test(s);
		s = s.replace(/\b(?:circumference|circ|around|diameter|dia|across)\b\.?/g, ' ').replace(/\s+/g, ' ').trim();
		var m = s.match(/^(\d+(?:\.\d+)?)\s*(mm|cm)$/);
		if (m) {
			var v = parseFloat(m[1]) * (m[2] === 'cm' ? 10 : 1);
			if (!circ && v >= 30 && v <= 100) { return { mm: v, text: fmt(v) + ' mm inner diameter', rank: 3 }; }
			if (!dia && v > 110 && v < 300) { return { mm: v / Math.PI, text: fmt(v) + ' mm around (' + fmt(v / Math.PI) + ' mm across)', rank: 3 }; }
			return { range: true };
		}
		// Inches with a fraction: "2 1/4", "2 1/4 in", "2 6/16".
		m = s.match(/^([1-3]) (\d{1,2}\/\d{1,2})\s*(?:in|inch|inches|")?$/);
		if (m && !circ) {
			var fin = readNumber(m[1] + ' ' + m[2]);
			if (isNaN(fin)) { return null; }
			return { mm: fin * MM_IN, text: m[1] + ' ' + m[2] + ' in (' + fmt(fin * MM_IN) + ' mm)', rank: 2 };
		}
		// Indian notation is inches + sixteenths ("2.6" = 2 6/16 in), so it only starts with 1–3
		// and the part after the dot is 0–15. "6.2" is cm and "2.75" is decimal inches (below).
		m = s.match(/^([1-3])(?:\s*([.\/\-:])\s*|\s)(\d{1,2})$/);
		if (m && !circ && parseInt(m[3], 10) <= 15) {
			var six = parseInt(m[3], 10);
			var note = '';
			// "2.1" is how many shops shorten 2.10 (there is no 2 1/16 size).
			if (m[3] === '1' && m[2] === '.') { six = 10; note = ' (read as ' + m[1] + '.10 = ' + m[1] + ' 10/16 in)'; }
			var lab = m[1] + '.' + six;
			for (var i = 0; i < data.bangles.length; i++) {
				if (data.bangles[i].label === lab) { return { mm: data.bangles[i].mm, text: 'Indian size ' + lab + ' (' + fmt(data.bangles[i].mm) + ' mm)' + note, rank: 2 }; }
			}
			var inch = parseInt(m[1], 10) + six / 16;
			if (six % 2) { note += '. ' + lab + ' is not a standard size (sizes go up in 2/16 in), so check the label with the shop'; }
			return { mm: inch * MM_IN, text: 'Indian size ' + lab + ' (' + m[1] + ' ' + six + '/16 in = ' + fmt(inch * MM_IN) + ' mm)' + note, rank: 2 };
		}
		m = s.match(/^(\d+(?:\.\d+)?)\s*(in|inch|inches|")?$/);
		if (m) {
			var x = parseFloat(m[1]);
			if (!circ && x >= 1.2 && x <= 3.6) { return { mm: x * MM_IN, text: x + ' in (' + fmt(x * MM_IN) + ' mm)', rank: 2 }; }
			if (m[2]) {
				// "7.5 in" can only be the distance around the inside, unless the shop says diameter.
				if (!dia && x >= 4.4 && x <= 11.8) { return { mm: x * MM_IN / Math.PI, text: x + ' in around (' + fmt(x * MM_IN / Math.PI) + ' mm across)', rank: 2 }; }
				return { range: true };
			}
			if (!circ && x >= 4.5 && x <= 9) { return { mm: x * 10, text: x + ' cm (' + fmt(x * 10) + ' mm)', rank: 1 }; }
		}
		return null;
	}
	function fitVerdict(kind, shopMm, myMm) {
		var d = shopMm - myMm;
		if (kind === 'ring') {
			// one US size is about 0.8 mm of diameter
			var sizes = Math.max(1, Math.round(Math.abs(d) / 0.4) / 2);
			var n = String(sizes).replace('.5', '½') + ' size' + (sizes === 1 ? '' : 's');
			if (Math.abs(d) <= 0.05) { return ['ok', 'Fits: same size.']; }
			if (Math.abs(d) <= 0.2) { return ['ok', 'Fits: within about ¼ size.']; }
			if (d > 0 && d <= 0.6) { return ['warn', 'A little loose (about ½ size bigger). Fine for wide bands or a big knuckle.']; }
			if (d < 0 && d >= -0.6) { return ['warn', 'A little tight (about ½ size smaller). Pick the next size up if you can.']; }
			return ['bad', d > 0 ? 'Too big: about ' + n + ' larger.' : 'Too small: about ' + n + ' smaller.'];
		}
		if (d >= -0.5 && d <= 1.8) { return ['ok', 'Fits: it should slide over the hand and sit well.']; }
		if (d > 1.8 && d <= 4) { return ['warn', 'Loose: it will slide over easily but move around on the wrist.']; }
		if (d < -0.5 && d >= -2) { return ['warn', 'Tight: it may not pass over the knuckles. Choose the next size up.']; }
		return ['bad', d > 0 ? 'Too big: it may slip off the hand.' : 'Too small: it will not go over the hand.'];
	}
	// The "Will it fit?" panel. getCurrent() returns { label, mm } of the size shown in the tool.
	function renderFit(root, kind, getCurrent) {
		var panel = el('div', { 'class': 'rbs-panel rbs-fit' });
		var eg = kind === 'ring' ? 'e.g. UK O, EU 54, 7.5 or 17.3 mm' : 'e.g. 2.6, 2/8 or 6.2 cm';
		panel.innerHTML =
			'<h2 class="rbs-h">Will it fit? Check a shop\'s size</h2>' +
			'<p class="rbs-muted">Type the size from the product page and see how it compares.</p>' +
			'<div class="rbs-fit-row"><input type="text" class="rbs-fit-val" placeholder="' + eg + '" aria-label="Size on the shop page" autocomplete="off">' +
			'<label class="rbs-fit-who-l">for <select class="rbs-fit-who"></select></label></div>' +
			'<div class="rbs-fit-out" aria-live="polite"></div>';
		var input = $('.rbs-fit-val', panel), who = $('.rbs-fit-who', panel), out = $('.rbs-fit-out', panel);
		function fillWho() {
			var keep = who.value;
			var list = people().filter(function (x) { return x.kind === kind; });
			who.innerHTML = '<option value="">the size above</option>' + list.map(function (x) {
				return '<option value="' + escHtml(x.label) + '">' + escHtml(personTag(x)) + ' (' + escHtml(x.label.replace('Size ', '')) + ')</option>';
			}).join('');
			if (keep) { who.value = keep; }
		}
		function check() {
			var shop = (kind === 'ring' ? parseRing : parseBangle)(input.value);
			if (!input.value.trim()) { out.innerHTML = ''; return; }
			if (!shop) { out.innerHTML = '<p class="rbs-fit-res bad">Could not read that size. Try ' + eg + '.</p>'; return; }
			if (shop.range) { out.innerHTML = '<p class="rbs-fit-res bad">That is outside the range of real ' + kind + ' sizes. Check the number and the unit or country, ' + eg + '.</p>'; return; }
			if (shop.ask) {
				// "14" or "EU 14" can mean very different rings, so the visitor picks.
				out.innerHTML = '<p class="rbs-fit-res warn"><strong>' + escHtml(shop.ask) + '</strong></p>' +
					'<div class="rbs-actions">' + shop.picks.map(function (p) {
						return '<button type="button" class="rbs-btn secondary rbs-fit-pick" data-v="' + escHtml(p[0]) + '">' + escHtml(p[1]) + '</button>';
					}).join('') + '</div>';
				out.querySelectorAll('.rbs-fit-pick').forEach(function (b) {
					b.addEventListener('click', function () { input.value = b.getAttribute('data-v'); check(); input.focus(); });
				});
				return;
			}
			var mine = who.value
				? (kind === 'ring' ? ringByLabel(who.value) : bangleByLabel(who.value))
				: getCurrent();
			var myLabel = who.value ? who.value : (mine && mine.label);
			if (!mine) { out.innerHTML = '<p class="rbs-note">Find your own size above first, then compare it here.</p>'; return; }
			var v = fitVerdict(kind, shop.mm, mine.mm);
			out.innerHTML = '<p class="rbs-fit-res ' + v[0] + '"><strong>' + v[1] + '</strong></p>' +
				'<p class="rbs-note">Shop size read as ' + escHtml(shop.text) + '. Compared with ' + escHtml(myLabel) + ' (' + fmt(mine.mm) + ' mm). ' + (kind === 'ring' ? 'Different brands can vary by about ¼ size.' : 'Makers can differ a little, so ask the shop for the inside diameter in mm.') + '</p>';
		}
		input.addEventListener('input', check);
		who.addEventListener('change', check);
		fillWho();
		root.appendChild(panel);
		return { refresh: function () { fillWho(); check(); } };
	}

	function scrollToNext(panel) {
		var next = panel.nextElementSibling;
		if (next && next.scrollIntoView) {
			next.scrollIntoView({ behavior: 'smooth', block: 'start' });
		}
	}

	/* --------------------------------------------------------- calibration */

	// Coins for calibrating without a card (official diameters).
	var COINS = [
		{ id: 'in10', name: 'India ₹10 coin', short: '₹10', mm: 27 },
		{ id: 'pk10', name: 'Pakistan Rs 10 coin', short: 'Rs 10', mm: 25.5 },
		{ id: 'us25', name: 'US quarter (25¢)', short: '25¢', mm: 24.26 },
		{ id: 'uk10p', name: 'UK 10p coin', short: '10p', mm: 24.5 },
		{ id: 'eu2', name: '€2 coin', short: '€2', mm: 25.75 }
	];
	function defaultCoin() {
		var langs = (navigator.languages || [navigator.language || '']).join(',').toLowerCase();
		if (/-pk\b|\bur\b/.test(langs)) { return 'pk10'; }
		return { in: 'in10', uk: 'uk10p', eu: 'eu2' }[guessSystem()] || 'us25';
	}

	function renderCalibration(root, onDone) {
		var panel = el('div', { 'class': 'rbs-panel rbs-cal' });
		var badge = calibrated
			? '<span class="rbs-badge ok">Screen calibrated</span>'
			: '<span class="rbs-badge">Not calibrated – sizes approximate</span>';
		panel.innerHTML =
			'<div class="rbs-cal-status"><h2 class="rbs-h">Step 1: Calibrate your screen</h2>' + badge + '</div>' +
			'<div class="rbs-cal-intro"><span class="rbs-art-wrap"></span><p class="rbs-muted rbs-cal-help"></p></div>' +
			'<div class="rbs-cal-mode"><button type="button" class="rbs-link rbs-coin-toggle">No card? Use a coin</button>' +
			'<select class="rbs-coin-sel rbs-hidden" aria-label="Coin">' + COINS.map(function (c) {
				return '<option value="' + c.id + '"' + (c.id === defaultCoin() ? ' selected' : '') + '>' + c.name + ' – ' + c.mm + ' mm</option>';
			}).join('') + '</select></div>' +
			// Slider sits above the card: the card grows downwards, so the −/+ buttons stay under the finger.
			'<div class="rbs-slider-row"><button type="button" class="rbs-step" data-d="-1" aria-label="Smaller">−</button>' +
			'<input type="range" min="2" max="12" step="0.01" value="' + ppm + '" aria-label="Card outline size">' +
			'<button type="button" class="rbs-step" data-d="1" aria-label="Larger">+</button></div>' +
			'<div class="rbs-card-stage"><div class="rbs-card"></div></div>' +
			'<div class="rbs-btn-row"><button type="button" class="rbs-btn rbs-cal-save">Save calibration</button>' +
			'<button type="button" class="rbs-link rbs-cal-toggle">' + (calibrated ? 'Hide' : 'Skip for now (sizes will be approximate)') + '</button></div>';

		var card = $('.rbs-card', panel);
		var range = $('input[type=range]', panel);
		var stage = $('.rbs-card-stage', panel);
		var help = $('.rbs-cal-help', panel);
		var upright = null;
		var coin = null; // null = card mode
		var coinSel = $('.rbs-coin-sel', panel);
		var coinToggle = $('.rbs-coin-toggle', panel);
		function coinById(id) { for (var i = 0; i < COINS.length; i++) { if (COINS[i].id === id) { return COINS[i]; } } return COINS[0]; }
		coinToggle.addEventListener('click', function () {
			coin = coin ? null : coinById(coinSel.value);
			coinSel.classList.toggle('rbs-hidden', !coin);
			coinToggle.textContent = coin ? 'Use a card instead (more accurate)' : 'No card? Use a coin';
			upright = null;
			draw();
		});
		coinSel.addEventListener('change', function () { coin = coinById(coinSel.value); upright = null; draw(); });

		function draw() {
			if (coin) {
				if (upright !== 'coin') {
					upright = 'coin';
					help.innerHTML = 'Lay a <strong>' + coin.name + '</strong> flat on the screen inside the circle. Drag the slider until the circle is exactly the size of the coin.';
					card.textContent = coin.short;
					card.classList.add('coin');
					card.classList.remove('upright');
					$('.rbs-art-wrap', panel).innerHTML = '';
				}
				card.style.width = card.style.height = (ppm * coin.mm) + 'px';
				range.setAttribute('aria-valuetext', fmt(ppm * 25.4, 0) + ' pixels per inch');
				return;
			}
			card.classList.remove('coin');
			if (upright === 'coin') { upright = null; }
			// A bank card (85.6 mm) is wider than a phone screen (~65–70 mm), so on narrow
			// screens the card is held upright and its short side (53.98 mm) is matched.
			// The outline is always drawn at true size; it never shrinks to fit.
			var isUpright = stage.clientWidth < 480;
			if (isUpright !== upright) {
				upright = isUpright;
				help.innerHTML = upright
					? 'Hold a bank card, or an ID card of the same size, <strong>upright</strong> against the screen. Drag the slider until the drawn card is exactly as wide as your card\'s <strong>short side</strong>.'
					: 'Hold a bank card, or an ID card of the same size, against the screen. Drag the slider until the drawn card is exactly the width of your card.';
				card.textContent = upright ? 'Match the card\'s short side' : 'Match the card width';
				card.classList.toggle('upright', upright);
				$('.rbs-art-wrap', panel).innerHTML = cardArt(upright);
			}
			var w = ppm * (upright ? CARD_SHORT_MM : CARD_MM);
			var h = ppm * (upright ? CARD_MM : CARD_SHORT_MM);
			card.style.width = w + 'px';
			card.style.height = h + 'px';
			card.style.setProperty('--rbs-r', (ppm * CARD_RADIUS_MM) + 'px');
			range.setAttribute('aria-valuetext', fmt(ppm * 25.4, 0) + ' pixels per inch');
		}
		range.addEventListener('input', function () { ppm = parseFloat(range.value); draw(); });
		panel.querySelectorAll('.rbs-step').forEach(function (b) {
			b.addEventListener('click', function () {
				ppm = Math.min(12, Math.max(2, ppm + 0.02 * parseInt(b.getAttribute('data-d'), 10)));
				range.value = ppm;
				draw();
			});
		});
		$('.rbs-cal-save', panel).addEventListener('click', function () {
			calibrated = true;
			store(STORE_KEY, String(ppm));
			store(DPR_KEY, String(window.devicePixelRatio || 1));
			$('.rbs-badge', panel).outerHTML = '<span class="rbs-badge ok">Screen calibrated</span>';
			$('.rbs-cal-toggle', panel).textContent = 'Hide';
			collapse(true);
			onDone();
			setStep(root, 2);
			scrollToNext(panel);
		});
		var body = Array.prototype.slice.call(panel.children, 1);
		function collapse(yes) {
			body.forEach(function (c) { c.classList.toggle('rbs-hidden', yes); });
			var t = el('button', { type: 'button', 'class': 'rbs-btn secondary rbs-cal-reopen' }, 'Re-calibrate');
			var old = $('.rbs-cal-reopen', panel);
			if (old) { old.remove(); }
			if (yes) {
				t.addEventListener('click', function () { collapse(false); setStep(root, 1); });
				panel.appendChild(t);
			}
		}
		$('.rbs-cal-toggle', panel).addEventListener('click', function () {
			collapse(true);
			setStep(root, 2);
			scrollToNext(panel);
		});
		root.appendChild(panel);
		draw();
		if (calibrated) { collapse(true); }
		window.addEventListener('resize', draw);
		onScale(function () { range.value = ppm; draw(); });
	}

	/* --------------------------------------------------------- circle stage */

	// Keep a circle stage as tall as its largest size needs, so the slider under it never moves.
	function reserveStage(stage, maxMm) {
		var px = maxMm * ppm;
		var tip = px > stage.clientWidth - 4 ? 90 : 0; // room for the 2–3 line "wider than your screen" hint
		stage.style.minHeight = Math.max(260, Math.max(px + 40, 220) + 26 + tip) + 'px';
	}

	function circleStage(mm, label, stageWidth) {
		var px = mm * ppm;
		var size = Math.max(px + 40, 220);
		var wide = stageWidth && px > stageWidth - 4;
		var svg =
			'<svg width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '" aria-hidden="true">' +
			'<circle class="rbs-circle-inner" cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + px / 2 + '"/>' +
			'<circle class="rbs-circle" cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + px / 2 + '"/>' +
			'<line class="rbs-center" x1="' + (size / 2 - 6) + '" y1="' + size / 2 + '" x2="' + (size / 2 + 6) + '" y2="' + size / 2 + '"/>' +
			'<line class="rbs-center" x1="' + size / 2 + '" y1="' + (size / 2 - 6) + '" x2="' + size / 2 + '" y2="' + (size / 2 + 6) + '"/>' +
			'</svg><div class="rbs-stage-label">' + label + '</div>';
		if (wide) {
			svg += '<div class="rbs-stage-tip">Wider than your screen: let the bangle hang over the sides and line up the <strong>top and bottom</strong> of the circle with its inside edge.</div>';
		}
		return svg;
	}

	function resultTable(rows) {
		return '<table>' + rows.map(function (r) {
			return '<tr><td>' + r[0] + '</td><td>' + r[1] + '</td></tr>';
		}).join('') + '</table>';
	}

	function nearestRing(mm) {
		var best = data.rings[0], bd = 99;
		data.rings.forEach(function (r) {
			// "<=": exactly between two sizes gives the larger one (the site's own advice).
			var d = Math.abs(r.mm - mm);
			if (d <= bd + 1e-9) { bd = d; best = r; }
		});
		return best;
	}
	function nearestBangleUp(mm) {
		for (var i = 0; i < data.bangles.length; i++) {
			// The first size at least as wide as the hand (0.05 mm only absorbs rounding).
			if (data.bangles[i].mm >= mm - 0.05) { return data.bangles[i]; }
		}
		return null; // wider than the biggest standard size
	}
	// Sizes made below the chart (1.4, 1.6, 1.8, mostly newborn gold): the first one at least mm wide, or null.
	function babyBangle(mm) {
		for (var six = 20; six <= 24; six += 2) {
			var w = six / 16 * MM_IN;
			if (w >= mm - 0.05) { return { label: '1.' + (six - 16), mm: w }; }
		}
		return null;
	}

	/* Range checks for typed measurements (all in mm). Outside the range the
	 * tool shows a warning instead of a confident size. */
	var RANGES = {
		ring: [11, 26],      // ring inner diameter
		hand: [100, 300],    // hand circumference for bangles (10–30 cm)
		wrist: [100, 280]    // wrist circumference (10–28 cm)
	};
	function inRange(kind, mm) { return mm >= RANGES[kind][0] && mm <= RANGES[kind][1]; }
	// units: the units this tool offers ("mm / inch" for rings, "cm / inch" for hand and wrist).
	// comma: the number looks like a decimal comma went wrong (17,3 read as 173); eg: a sample decimal.
	function rangeWarning(what, units, comma, eg) {
		return '<p class="rbs-fit-res bad">That looks outside the normal range for ' + what + '. Check the unit (' + units + ').' +
			(comma ? ' Use a dot for decimals (' + eg + ').' : '') + '</p>';
	}
	function commaWarning(eg) {
		return '<p class="rbs-fit-res bad">Could not read that number. Use a dot for decimals (' + eg + ').</p>';
	}
	// A number field cannot read "17,3" (badInput, the value is empty); some browsers read it as 173.
	function badNumber(input) { return !!(input.validity && input.validity.badInput); }
	function looksLikeComma(input, kind, mm) {
		return /,/.test(input.value) || (!inRange(kind, mm) && inRange(kind, mm / 10));
	}
	// When the unit select changes, convert the number already typed instead of re-reading it in the new unit.
	// The box shows a rounded number after a switch, so the exact mm is kept until the visitor types again.
	// Returns a reader: the exact mm for the number now in the box.
	function convertOnUnitChange(input, select, toMm) {
		var prev = select.value, exact = null;
		input.addEventListener('input', function () { exact = null; }, true);
		select.addEventListener('change', function () {
			var v = parseFloat(input.value);
			if (v) {
				var mm = exact === null ? toMm(v, prev) : exact;
				exact = mm;
				var back = toMm(1, select.value);
				var nv = mm / back;
				var dp = nv < 5 ? 2 : 1; // inches need two decimals (0.68 in), mm and cm one
				input.value = String(Math.round(nv * Math.pow(10, dp)) / Math.pow(10, dp));
			}
			prev = select.value;
		}, true);
		return function () { return exact === null ? toMm(parseFloat(input.value), select.value) : exact; };
	}

	// Unique ids so each <label for> points at its own input, even with two tools on a page.
	var uidN = 0;
	function uid(p) { uidN += 1; return 'rbs-' + p + '-' + uidN; }
	// Uncalibrated + read off the screen = approximate. Typed measurements are never approximate.
	function approxPre(ax) { return ax ? '<span class="rbs-big-pre">Approximate:</span> ' : ''; }

	function approxNote() {
		return calibrated ? '' : '<p class="rbs-note rbs-approx">⚠ Screen not calibrated: the circle is approximate. Calibrate above for an exact result.</p>';
	}

	/* ------------------------------------------------------------- ring */

	/* ------------------------------------------------- bangle from a photo */
	/* The visitor photographs a bangle lying flat next to a coin, then fits
	 * one circle to the coin and one to the bangle's inside edge. The coin's
	 * known diameter turns pixels into mm, so no screen calibration is needed
	 * and any adult bangle works on any phone. The photo is only drawn on a
	 * canvas in the browser; it is never uploaded. */
	function photoMarkup() {
		var coinOpts = COINS.map(function (c) { return '<option value="' + c.id + '">' + c.name + ' (' + c.mm + ' mm)</option>'; }).join('');
		return '<div class="rbs-m-photo rbs-hidden">' +
			'<ol class="rbs-photo-how">' +
			'<li>Lay a bangle that fits you flat on a plain table or floor. Put a coin next to it, not touching.</li>' +
			'<li>Hold your phone straight above them, about 40 cm away (zoom in a little so both fill the photo). Keep the phone flat, not tilted.</li>' +
			'<li>Choose the photo below, then fit the two circles.</li>' +
			'</ol>' +
			'<div class="rbs-field"><label>Coin in the photo <select class="rbs-photo-coin">' + coinOpts + '</select></label></div>' +
			'<label class="rbs-btn rbs-photo-pick">Take or choose a photo<input type="file" accept="image/*" class="rbs-photo-file"></label>' +
			'<p class="rbs-muted rbs-photo-private">Your photo stays on your device. It is not uploaded anywhere.</p>' +
			'<div class="rbs-photo-work rbs-hidden">' +
			'<div class="rbs-methods rbs-photo-tabs">' +
			'<button type="button" class="rbs-method" data-t="coin" aria-pressed="true">1. Fit the coin</button>' +
			'<button type="button" class="rbs-method" data-t="bangle" aria-pressed="false">2. Fit the bangle\'s inside edge</button>' +
			'</div>' +
			'<p class="rbs-muted rbs-photo-tip"></p>' +
			'<div class="rbs-photo-stage"><canvas class="rbs-photo-canvas" aria-label="Your photo with the measuring circles"></canvas></div>' +
			'<div class="rbs-slider-row"><button type="button" class="rbs-step" data-d="-1" aria-label="Smaller circle">−</button>' +
			'<input type="range" class="rbs-photo-r" min="5" max="2000" step="0.5" value="100" aria-label="Circle size">' +
			'<button type="button" class="rbs-step" data-d="1" aria-label="Larger circle">+</button></div>' +
			'<div class="rbs-photo-zoom"><button type="button" class="rbs-btn secondary rbs-photo-zin">Zoom in</button>' +
			'<button type="button" class="rbs-btn secondary rbs-photo-zout">Zoom out</button></div>' +
			'</div>' +
			'</div>';
	}
	// box: the .rbs-m-photo element. onMm(mm | null): called with the measured inside diameter.
	function wirePhoto(box, onMm) {
		var coinSel = $('.rbs-photo-coin', box);
		coinSel.value = defaultCoin();
		var file = $('.rbs-photo-file', box);
		var work = $('.rbs-photo-work', box);
		var canvas = $('.rbs-photo-canvas', box);
		var ctx = canvas.getContext('2d');
		var range = $('.rbs-photo-r', box);
		var tip = $('.rbs-photo-tip', box);
		var img = null, url = null;
		var circles = { coin: null, bangle: null };
		var touched = { coin: false, bangle: false };
		var active = 'coin';
		var zoom = 1, view = { s: 1, ox: 0, oy: 0 };
		var TIPS = {
			coin: 'Drag on the photo to move the gold circle onto the coin. Use the slider until it sits exactly on the coin\'s outer edge.',
			bangle: 'Now drag the blue circle into the bangle and use the slider until it sits on the <strong>inside</strong> edge of the bangle (the edge that touches your hand).'
		};

		function coinMm() {
			for (var i = 0; i < COINS.length; i++) { if (COINS[i].id === coinSel.value) { return COINS[i].mm; } }
			return COINS[0].mm;
		}
		function layout() {
			if (!img) { return; }
			var w = canvas.parentNode.clientWidth || 320;
			var maxH = Math.max(260, Math.round((window.innerHeight || 700) * 0.6));
			var fitS = Math.min(w / img.naturalWidth, maxH / img.naturalHeight);
			var cw = Math.round(img.naturalWidth * fitS), ch = Math.round(img.naturalHeight * fitS);
			var d = window.devicePixelRatio || 1;
			canvas.style.width = cw + 'px';
			canvas.style.height = ch + 'px';
			canvas.width = Math.round(cw * d);
			canvas.height = Math.round(ch * d);
			view.s = fitS * zoom;
			var c = circles[active];
			// When zoomed, keep the active circle in the middle of the view.
			view.ox = zoom > 1 ? cw / 2 - c.x * view.s : 0;
			view.oy = zoom > 1 ? ch / 2 - c.y * view.s : 0;
			view.ox = Math.min(0, Math.max(cw - img.naturalWidth * view.s, view.ox));
			view.oy = Math.min(0, Math.max(ch - img.naturalHeight * view.s, view.oy));
			draw();
		}
		function draw() {
			var d = window.devicePixelRatio || 1;
			ctx.setTransform(d, 0, 0, d, 0, 0);
			ctx.clearRect(0, 0, canvas.width, canvas.height);
			ctx.drawImage(img, view.ox, view.oy, img.naturalWidth * view.s, img.naturalHeight * view.s);
			['coin', 'bangle'].forEach(function (k) {
				var c = circles[k];
				var x = view.ox + c.x * view.s, y = view.oy + c.y * view.s, r = c.r * view.s;
				ctx.lineWidth = k === active ? 2 : 1.5;
				ctx.strokeStyle = 'rgba(255,255,255,0.9)';
				ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.lineWidth += 2; ctx.stroke();
				ctx.lineWidth -= 2;
				ctx.strokeStyle = k === 'coin' ? '#b7791f' : '#1d4ed8';
				ctx.setLineDash(k === active ? [] : [6, 4]);
				ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
				ctx.setLineDash([]);
				ctx.beginPath(); ctx.moveTo(x - 5, y); ctx.lineTo(x + 5, y); ctx.moveTo(x, y - 5); ctx.lineTo(x, y + 5); ctx.stroke();
			});
		}
		// No size until both circles were fitted: the coin circle sets the scale.
		function result() {
			if (!img) { onMm(null); return; }
			if (!touched.coin || !touched.bangle) {
				onMm(null, touched.coin || touched.bangle ? 'Fit the gold circle to the coin first (step 1), then the blue circle to the bangle.' : '');
				return;
			}
			onMm(circles.bangle.r / circles.coin.r * coinMm());
		}
		function setActive(k) {
			active = k;
			box.querySelectorAll('.rbs-photo-tabs .rbs-method').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-t') === k ? 'true' : 'false'); });
			tip.innerHTML = TIPS[k];
			range.max = Math.round(Math.max(img.naturalWidth, img.naturalHeight) / 2);
			range.step = Math.max(0.5, Math.round(range.max / 1200 * 2) / 2);
			range.value = circles[k].r;
			layout();
		}
		function load(f) {
			if (!f || !/^image\//.test(f.type || 'image/')) { return; }
			if (url) { URL.revokeObjectURL(url); }
			url = URL.createObjectURL(f);
			var im = new Image();
			im.onload = function () {
				img = im;
				var W = img.naturalWidth, H = img.naturalHeight, m = Math.min(W, H);
				circles.coin = { x: W * 0.78, y: H * 0.5, r: m * 0.08 };
				circles.bangle = { x: W * 0.4, y: H * 0.5, r: m * 0.25 };
				touched = { coin: false, bangle: false };
				zoom = 1;
				work.classList.remove('rbs-hidden');
				setActive('coin');
				result();
			};
			im.onerror = function () { tip.textContent = 'That photo could not be opened. Try a JPG or PNG photo.'; work.classList.remove('rbs-hidden'); };
			im.src = url;
		}
		file.addEventListener('change', function () { load(file.files && file.files[0]); });
		coinSel.addEventListener('change', result);
		box.querySelectorAll('.rbs-photo-tabs .rbs-method').forEach(function (b) {
			b.addEventListener('click', function () { setActive(b.getAttribute('data-t')); });
		});
		range.addEventListener('input', function () {
			circles[active].r = parseFloat(range.value); touched[active] = true; draw(); result();
		});
		box.querySelectorAll('.rbs-slider-row .rbs-step').forEach(function (b) {
			b.addEventListener('click', function () {
				var step = parseFloat(range.step) || 1;
				circles[active].r = Math.max(parseFloat(range.min), circles[active].r + step * parseInt(b.getAttribute('data-d'), 10));
				range.value = circles[active].r; touched[active] = true; draw(); result();
			});
		});
		$('.rbs-photo-zin', box).addEventListener('click', function () { zoom = Math.min(8, zoom * 2); layout(); });
		$('.rbs-photo-zout', box).addEventListener('click', function () { zoom = Math.max(1, zoom / 2); layout(); });
		// Drag anywhere on the photo to move the active circle.
		var drag = null;
		canvas.addEventListener('pointerdown', function (e) {
			if (!img) { return; }
			drag = { x: e.clientX, y: e.clientY, cx: circles[active].x, cy: circles[active].y };
			try { canvas.setPointerCapture(e.pointerId); } catch (er) {}
			e.preventDefault();
		});
		canvas.addEventListener('pointermove', function (e) {
			if (!drag) { return; }
			circles[active].x = drag.cx + (e.clientX - drag.x) / view.s;
			circles[active].y = drag.cy + (e.clientY - drag.y) / view.s;
			touched[active] = true;
			draw();
		});
		function end() { if (drag) { drag = null; if (zoom > 1) { layout(); } result(); } }
		canvas.addEventListener('pointerup', end);
		canvas.addEventListener('pointercancel', end);
		window.addEventListener('resize', function () { if (img && !box.classList.contains('rbs-hidden')) { layout(); } });
		return {
			activate: function () { if (img) { layout(); } result(); }
		};
	}

	function renderRing(root, method) {
		var idx = 8; // US 7
		var mmId = uid('ring-mm');
		var panel = el('div', { 'class': 'rbs-panel' });
		panel.innerHTML =
			'<h2 class="rbs-h">Step 2: Find your ring size</h2>' + savedLine() +
			'<div class="rbs-methods">' +
			'<button type="button" class="rbs-method" data-m="match" aria-pressed="true">Match a ring I own</button>' +
			'<button type="button" class="rbs-method" data-m="mm" aria-pressed="false">I know the diameter / circumference</button>' +
			'</div>' +
			'<div class="rbs-m-match">' +
			'<p class="rbs-muted">Place your ring flat on the screen. Move the slider until the blue circle lines up with the <strong>inside</strong> edge of the ring.</p>' +
			'<div class="rbs-stage"></div>' +
			'<div class="rbs-slider-row"><button type="button" class="rbs-step" data-d="-1" aria-label="Smaller">−</button>' +
			'<input type="range" min="0" max="' + (data.rings.length - 1) + '" step="1" value="' + idx + '" aria-label="Ring size">' +
			'<button type="button" class="rbs-step" data-d="1" aria-label="Larger">+</button></div>' +
			'</div>' +
			'<div class="rbs-m-mm rbs-hidden">' +
			'<div class="rbs-field"><label for="' + mmId + '">Measurement</label><input type="number" step="0.1" min="10" max="80" class="rbs-mm-val" id="' + mmId + '" value="17.3" inputmode="decimal">' +
			'<select class="rbs-mm-type" aria-label="Measurement type"><option value="d">inner diameter (mm)</option><option value="c">inner circumference (mm)</option><option value="di">inner diameter (inch)</option><option value="ci">inner circumference (inch)</option></select></div>' +
			'</div>' +
			'<div class="rbs-result"></div>' + approxNote();

		var stage = $('.rbs-stage', panel);
		var range = $('input[type=range]', panel);
		var result = $('.rbs-result', panel);

		var lastRing = null, lastFromMm = false;
		var tracker = resultTracker('ring');
		var chosen = { match: false, mm: false }; // per method: the starting size is not the visitor's result
		function show(r, fromMm) {
			lastRing = r; lastFromMm = fromMm;
			var userSet = fromMm ? chosen.mm : chosen.match;
			var others = ['us', 'uk', 'eu', 'in'].filter(function (k) { return k !== ringSystem; })
				.map(function (k) { return ringIn(r, k); }).join(' · ');
			var picker = '<label class="rbs-sys">Show sizes for <select class="rbs-sys-sel">' +
				Object.keys(SYSTEMS).map(function (k) { return '<option value="' + k + '"' + (k === ringSystem ? ' selected' : '') + '>' + SYSTEMS[k] + '</option>'; }).join('') +
				'</select></label>';
			var ax = !fromMm && !calibrated;
			var ringSizeText = (ax ? 'My approximate ring size (screen not calibrated) is US ' : 'My ring size is US ') + r.us + ' / UK ' + r.uk + ' / EU ' + r.eu + ' / India ' + r.india + ' (' + fmt(r.mm) + ' mm inside diameter).';
			result.innerHTML =
				'<div class="rbs-result-top"><span class="rbs-kicker">' + (fromMm ? 'Closest ring size' : (ax ? 'Your ring size · screen not calibrated' : 'Your ring size')) + '</span>' + picker + '</div>' +
				'<div class="rbs-big">' + approxPre(ax) + ringIn(r, ringSystem) + '</div>' +
				'<div class="rbs-sub">= ' + others + ' · ' + fmt(r.mm) + ' mm inside</div>' +
				sendBackButton('ring', ringSizeText, userSet) +
				resultActions('ring', 'US ' + r.us, ringSizeText + ' Find yours free:', userSet) +
				'<details class="rbs-more"><summary>All sizes and measurements</summary>' +
				resultTable([
					['US / Canada', r.us],
					['UK / Australia / NZ', r.uk],
					['EU / ISO (circumference)', r.eu],
					['India / Pakistan', r.india],
					['Inner diameter', fmt(r.mm) + ' mm (' + fmt(r.mm / MM_IN, 2) + ' in)'],
					['Inner circumference', fmt(r.circ) + ' mm']
				]) + '</details>' +
				'<p class="rbs-note">' + (fromMm ? '' : 'With careful card calibration the sizer is designed to be within about ±¼ size (a coin is less exact). ') + 'Fingers swell in heat and in the evening; measure at room temperature.</p>';
			$('.rbs-sys-sel', result).addEventListener('change', function (e) {
				ringSystem = e.target.value;
				store(SYSTEM_KEY, ringSystem);
				show(lastRing, lastFromMm);
			});
			wireActions(result, function () { paintSaved(); if (fit) { fit.refresh(); } }, {
				confirm: function () { chosen[fromMm ? 'mm' : 'match'] = true; show(r, fromMm); },
				kind: 'ring', title: ax ? 'approximate ring size' : 'ring size', big: ringIn(r, ringSystem),
				rows: [['US / Canada', String(r.us)], ['UK / Australia', r.uk], ['EU / ISO', String(r.eu)], ['India / Pakistan', String(r.india)], ['Inside diameter', fmt(r.mm) + ' mm'], ['Inside circumference', fmt(r.circ) + ' mm']]
			});
			wireSendBack(result);
			if (userSet) { tracker.result('US ' + r.us, fromMm ? 'mm' : 'match', fromMm ? 'n/a' : (calibrated ? 'yes' : 'no')); } else { tracker.cancel(); }
			if (fit) { fit.refresh(); }
		}
		function drawMatch() {
			var r = data.rings[idx];
			reserveStage(stage, data.rings[data.rings.length - 1].mm);
			stage.innerHTML = circleStage(r.mm, 'Inner diameter ' + fmt(r.mm) + ' mm · US ' + r.us, stage.clientWidth);
			range.setAttribute('aria-valuetext', 'US ' + r.us + ', UK ' + r.uk + ', ' + fmt(r.mm) + ' mm');
			show(r, false);
		}
		range.addEventListener('input', function () { chosen.match = true; idx = parseInt(range.value, 10); drawMatch(); setStep(root, 3); });
		panel.querySelectorAll('.rbs-m-match .rbs-step').forEach(function (b) {
			b.addEventListener('click', function () {
				chosen.match = true;
				idx = Math.min(data.rings.length - 1, Math.max(0, idx + parseInt(b.getAttribute('data-d'), 10)));
				range.value = idx; drawMatch(); setStep(root, 3);
			});
		});
		function ringToMm(v, t) { return t === 'c' ? v / Math.PI : (t === 'di' ? v * MM_IN : (t === 'ci' ? v * MM_IN / Math.PI : v)); }
		function clearRing(html) {
			lastRing = null;
			tracker.cancel();
			result.innerHTML = html || '';
			if (fit) { fit.refresh(); }
		}
		function fromMm() {
			var input = $('.rbs-mm-val', panel);
			var v = parseFloat(input.value);
			if (isNaN(v)) { clearRing(badNumber(input) ? commaWarning('17.3') : ''); return; }
			var d = readMm();
			if (!inRange('ring', d)) { clearRing(rangeWarning('a ring (11–26 mm or 0.43–1.02 in across, 35–82 mm or 1.4–3.2 in around)', 'mm / inch', looksLikeComma(input, 'ring', d), '17.3')); return; }
			// Outside the chart (US 3 to US 15): an estimate and the jeweller, not the "closest" end of the chart.
			var lo = data.rings[0], hi = data.rings[data.rings.length - 1];
			if (d < lo.mm - 0.4 || d > hi.mm + 0.4) {
				var small = d < lo.mm;
				var x = Math.round((small ? lo.us + (d - lo.mm) / 0.81 : hi.us + (d - hi.mm) / 0.81) * 2) / 2;
				var about = x < 0.5 ? 'below US ½' : 'about US ' + (Math.floor(x) || '') + (x % 1 ? '½' : '');
				clearRing('<p class="rbs-fit-res warn">That is ' + (small ? 'smaller' : 'larger') + ' than the sizes on our chart (US ' + lo.us + ' to US ' + hi.us + '). ' + fmt(d) + ' mm across is ' + about + '. ' +
					(small ? 'Kids\', midi and knuckle rings use these sizes; ask the jeweller.' : 'Sizes this large are usually made to order; ask the jeweller.') + '</p>');
				return;
			}
			show(nearestRing(d), true);
		}
		var readMm = convertOnUnitChange($('.rbs-mm-val', panel), $('.rbs-mm-type', panel), ringToMm);
		$('.rbs-mm-val', panel).addEventListener('input', function () { chosen.mm = true; fromMm(); });
		$('.rbs-mm-type', panel).addEventListener('change', fromMm);

		panel.querySelectorAll('.rbs-method').forEach(function (b) {
			b.addEventListener('click', function () {
				panel.querySelectorAll('.rbs-method').forEach(function (x) { x.setAttribute('aria-pressed', 'false'); });
				b.setAttribute('aria-pressed', 'true');
				var m = b.getAttribute('data-m');
				$('.rbs-m-match', panel).classList.toggle('rbs-hidden', m !== 'match');
				$('.rbs-m-mm', panel).classList.toggle('rbs-hidden', m !== 'mm');
				// The "screen not calibrated" warning is about matching on screen only, not typed sizes.
				var ap = $('.rbs-approx', panel);
				if (ap) { ap.classList.toggle('rbs-hidden', m !== 'match'); }
				if (m === 'match') { drawMatch(); } else { fromMm(); }
			});
		});

		var fit = null;
		var paintSaved = wireSaved(panel, 'ring', function (label) {
			for (var i = 0; i < data.rings.length; i++) { if ('US ' + data.rings[i].us === label) { return i; } }
			return -1;
		}, function (i) {
			chosen.match = true;
			idx = i; range.value = i;
			$('.rbs-method[data-m="match"]', panel).click();
		});
		panel.insertBefore(askBox('ring'), $('.rbs-result', panel).nextSibling);
		root.appendChild(panel);
		fit = renderFit(root, 'ring', function () { return lastRing ? { label: 'US ' + lastRing.us, mm: lastRing.mm } : null; });
		drawMatch();
		if (method === 'mm') { $('.rbs-method[data-m="mm"]', panel).click(); }
		// After calibration only the "match" view depends on the screen scale.
		var redraw = function () {
			if (!$('.rbs-m-match', panel).classList.contains('rbs-hidden')) { drawMatch(); }
		};
		redraw.cancel = tracker.cancel;
		return redraw;
	}

	/* ----------------------------------------------------------- bangle */

	function renderBangle(root) {
		var idx = 6; // 2.6
		var handId = uid('hand');
		// India and Pakistan measure hands in cm; elsewhere a tape in inches is more common.
		var handCm = guessSystem() === 'in' || defaultCoin() === 'pk10';
		var panel = el('div', { 'class': 'rbs-panel' });
		panel.innerHTML =
			'<h2 class="rbs-h">Step 2: Find your bangle size</h2>' + savedLine() +
			'<div class="rbs-methods">' +
			'<button type="button" class="rbs-method" data-m="match" aria-pressed="true">Match a bangle I own</button>' +
			'<button type="button" class="rbs-method" data-m="hand" aria-pressed="false">Measure my hand</button>' +
			'<button type="button" class="rbs-method" data-m="photo" aria-pressed="false">From a photo</button>' +
			'</div>' +
			'<div class="rbs-m-match">' +
			'<p class="rbs-muted">Place a bangle that fits you on the screen. Move the slider until the circle lines up with its <strong>inside</strong> edge.</p>' +
			'<div class="rbs-stage"></div>' +
			'<div class="rbs-slider-row"><button type="button" class="rbs-step" data-d="-1" aria-label="Smaller">−</button>' +
			'<input type="range" min="0" max="' + (data.bangles.length - 1) + '" step="1" value="' + idx + '" aria-label="Bangle size">' +
			'<button type="button" class="rbs-step" data-d="1" aria-label="Larger">+</button></div>' +
			'</div>' +
			'<div class="rbs-m-hand rbs-hidden">' +
			'<p class="rbs-muted">Tuck your thumb into your palm (as if sliding on a bangle). Wrap a string or tape around the widest part of your hand, over the knuckles. Enter that length.</p>' +
			'<div class="rbs-field"><label for="' + handId + '">Hand circumference</label><input type="number" step="0.1" min="4" max="30" class="rbs-hand-val" id="' + handId + '" value="' + (handCm ? '20' : '8') + '" inputmode="decimal">' +
			'<select class="rbs-hand-unit" aria-label="Unit"><option value="in">inches</option><option value="cm"' + (handCm ? ' selected' : '') + '>cm</option></select></div>' +
			'</div>' +
			photoMarkup() +
			'<div class="rbs-result"></div>' + approxNote();

		var stage = $('.rbs-stage', panel);
		var range = $('input[type=range]', panel);
		var result = $('.rbs-result', panel);

		var lastBangle = null;
		var tracker = resultTracker('bangle');
		var chosen = { match: false, hand: false, photo: false }; // per method: the starting size is not the visitor's result
		// extra is only passed by the hand measurement, which does not depend on the screen.
		// method: 'match' (on screen), 'hand' or 'photo'. Only on-screen matching depends on calibration.
		function show(b, extra, method) {
			method = method || (extra === undefined ? 'match' : 'hand');
			lastBangle = b;
			var userSet = chosen[method];
			var ax = method === 'match' && !calibrated;
			var bangleSizeText = (ax ? 'My approximate bangle size (screen not calibrated) is ' : 'My bangle size is ') + b.label + ' (' + fmt(b.mm) + ' mm inside diameter).';
			result.innerHTML =
				'<div class="rbs-result-top"><span class="rbs-kicker">' + (ax ? 'Your bangle size · screen not calibrated' : 'Your bangle size') + '</span></div>' +
				'<div class="rbs-big">' + approxPre(ax) + 'Size ' + b.label + '</div>' +
				'<div class="rbs-sub">= ' + fmt(b.mm) + ' mm (' + fmt(b.inch, 3) + ' in) inside · ' + b.fit + '</div>' +
				sendBackButton('bangle', bangleSizeText, userSet) +
				resultActions('bangle', 'Size ' + b.label, bangleSizeText + ' Find yours free:', userSet) +
				'<details class="rbs-more"><summary>All measurements</summary>' +
				resultTable([
					['Indian bangle size', b.label],
					['Inner diameter', fmt(b.mm) + ' mm · ' + fmt(b.mm / 10, 2) + ' cm · ' + fmt(b.inch, 3) + ' in'],
					['Inner circumference', fmt(b.mm * Math.PI) + ' mm'],
					['Typical fit', b.fit]
				]) + '</details>' + (extra || '') +
				'<p class="rbs-note">Adult bangle sizes step by 2/16 inch (about 3.2 mm). If you are between sizes, choose the larger one for a bangle that slides over the hand.</p>';
			wireActions(result, function () { paintSaved(); if (fit) { fit.refresh(); } }, {
				confirm: function () { chosen[method] = true; show(b, extra, method); },
				kind: 'bangle', title: ax ? 'approximate bangle size' : 'bangle size', big: 'Size ' + b.label,
				rows: [['Indian size', b.label], ['Inside diameter', fmt(b.mm) + ' mm'], ['In centimetres', fmt(b.mm / 10, 2) + ' cm'], ['In inches', fmt(b.inch, 3) + ' in'], ['Inside circumference', fmt(b.mm * Math.PI) + ' mm'], ['Typical fit', b.fit]]
			});
			wireSendBack(result);
			if (userSet) { tracker.result(b.label, method, method === 'match' ? (calibrated ? 'yes' : 'no') : 'n/a'); } else { tracker.cancel(); }
			if (fit) { fit.refresh(); }
		}
		// No standard size fits: a message instead of a size, so nothing can be saved, shared or compared.
		function noSize(html) {
			lastBangle = null;
			tracker.cancel();
			result.innerHTML = html;
			if (fit) { fit.refresh(); }
		}
		function babyMessage(what, mm, baby) {
			return '<p class="rbs-fit-res warn">' + what + ' ' + fmt(mm) + ' mm across. That is below our chart, which starts at size ' + data.bangles[0].label + ' (' + fmt(data.bangles[0].mm) + ' mm). The nearest baby size is about ' + baby.label + ' (' + fmt(baby.mm) + ' mm); few shops stock it, so ask the jeweller. See the <a href="' + (data.home || '') + '/kids-bangle-size-chart/">kids bangle size chart</a>.</p>';
		}
		function drawMatch() {
			var b = data.bangles[idx];
			reserveStage(stage, data.bangles[data.bangles.length - 1].mm);
			stage.innerHTML = circleStage(b.mm, 'Inner diameter ' + fmt(b.mm) + ' mm · size ' + b.label, stage.clientWidth);
			range.setAttribute('aria-valuetext', 'Size ' + b.label + ', ' + fmt(b.mm) + ' mm');
			show(b);
		}
		range.addEventListener('input', function () { chosen.match = true; idx = parseInt(range.value, 10); drawMatch(); setStep(root, 3); });
		panel.querySelectorAll('.rbs-m-match .rbs-step').forEach(function (b) {
			b.addEventListener('click', function () {
				chosen.match = true;
				idx = Math.min(data.bangles.length - 1, Math.max(0, idx + parseInt(b.getAttribute('data-d'), 10)));
				range.value = idx; drawMatch(); setStep(root, 3);
			});
		});
		function handToMm(v, u) { return u === 'in' ? v * MM_IN : v * 10; }
		function fromHand() {
			var input = $('.rbs-hand-val', panel);
			var v = parseFloat(input.value);
			if (isNaN(v)) { noSize(badNumber(input) ? commaWarning('18.4') : ''); return; }
			var circMm = readHand();
			if (!inRange('hand', circMm)) {
				noSize(rangeWarning('a hand (10–30 cm / 4–12 in around)', 'cm / inch', looksLikeComma(input, 'hand', circMm), '18.4'));
				return;
			}
			var d = circMm / Math.PI;
			var b = nearestBangleUp(d);
			var top = data.bangles[data.bangles.length - 1];
			if (!b) {
				noSize('<p class="rbs-fit-res warn">Your hand is about ' + fmt(d) + ' mm across. That is larger than size ' + top.label + ' (' + fmt(top.mm) + ' mm), the biggest standard size, so no standard bangle will slide on. Ask the jeweller for a made-to-order kada at least ' + Math.ceil(d) + ' mm wide inside, or an openable bangle.</p>');
				return;
			}
			var baby = babyBangle(d);
			if (baby) { noSize(babyMessage('This hand is about', d, baby)); return; }
			var bi = data.bangles.indexOf(b);
			var lower = bi > 0 ? data.bangles[bi - 1] : null;
			// Hand only just over the size below: a soft glass chudi can be rolled on, rigid gold cannot.
			var roll = lower && d - lower.mm <= 1 && d <= b.mm
				? ' Very close to size ' + lower.label + ': a thin glass chudi can often be rolled on in ' + lower.label + ', but for a rigid gold bangle or kada buy ' + b.label + '.'
				: '';
			show(b, '<p class="rbs-note">Your hand circumference ' + fmt(circMm) + ' mm ≈ ' + fmt(d) + ' mm across. The bangle must be at least this wide inside.' + roll + ' Hands are not round, so this is an estimate: if you have a bangle that fits, use "Match a bangle I own" for a better result.</p>');
		}
		var readHand = convertOnUnitChange($('.rbs-hand-val', panel), $('.rbs-hand-unit', panel), handToMm);
		$('.rbs-hand-val', panel).addEventListener('input', function () { chosen.hand = true; fromHand(); });
		$('.rbs-hand-unit', panel).addEventListener('change', fromHand);

		panel.querySelectorAll('.rbs-method[data-m]').forEach(function (b) {
			b.addEventListener('click', function () {
				panel.querySelectorAll('.rbs-method[data-m]').forEach(function (x) { x.setAttribute('aria-pressed', 'false'); });
				b.setAttribute('aria-pressed', 'true');
				var m = b.getAttribute('data-m');
				$('.rbs-m-match', panel).classList.toggle('rbs-hidden', m !== 'match');
				$('.rbs-m-hand', panel).classList.toggle('rbs-hidden', m !== 'hand');
				$('.rbs-m-photo', panel).classList.toggle('rbs-hidden', m !== 'photo');
				var ap = $('.rbs-approx', panel);
				if (ap) { ap.classList.toggle('rbs-hidden', m !== 'match'); }
				if (m === 'match') { drawMatch(); } else if (m === 'hand') { fromHand(); } else { photo.activate(); }
			});
		});
		var photo = wirePhoto($('.rbs-m-photo', panel), function (mm, hint) {
			if (mm === null) { noSize(hint ? '<p class="rbs-fit-res warn">' + hint + '</p>' : ''); return; }
			if (mm < 30 || mm > 90) {
				noSize('<p class="rbs-fit-res bad">That gives ' + fmt(mm) + ' mm across, which is outside normal bangle sizes. Check that the coin selected matches the coin in the photo and that each circle sits on the right edge.</p>');
				return;
			}
			chosen.photo = true;
			var b = nearestBangleUp(mm - 0.8); // within 0.8 mm of a size counts as that size (photo error is about ±1 mm)
			var baby = babyBangle(mm - 0.8);
			if (!b || baby) {
				var last = data.bangles[data.bangles.length - 1];
				noSize(baby ? babyMessage('From your photo the bangle measures about', mm, baby)
					: '<p class="rbs-fit-res warn">From your photo the bangle measures about ' + fmt(mm) + ' mm across the inside. That is larger than size ' + last.label + ' (' + fmt(last.mm) + ' mm), the biggest standard size, so ask the jeweller for a made-to-order size. If that seems wrong, check the coin and both circles.</p>');
				return;
			}
			show(b, '<p class="rbs-note">From your photo the bangle measures about <strong>' + fmt(mm) + ' mm</strong> across the inside. The photo method is designed to be within about ±1 mm if the photo was taken from straight above. If the result is between two sizes, measure once more with a new photo.</p>', 'photo');
		});
		var fit = null;
		var paintSaved = wireSaved(panel, 'bangle', function (label) {
			for (var i = 0; i < data.bangles.length; i++) { if ('Size ' + data.bangles[i].label === label) { return i; } }
			return -1;
		}, function (i) {
			chosen.match = true;
			idx = i; range.value = i;
			$('.rbs-method[data-m="match"]', panel).click();
		});
		panel.insertBefore(askBox('bangle'), $('.rbs-result', panel).nextSibling);
		root.appendChild(panel);
		fit = renderFit(root, 'bangle', function () { return lastBangle ? { label: 'Size ' + lastBangle.label, mm: lastBangle.mm } : null; });
		drawMatch();
		// After calibration only the "match" view depends on the screen scale.
		var redraw = function () {
			if (!$('.rbs-m-match', panel).classList.contains('rbs-hidden')) { drawMatch(); }
		};
		redraw.cancel = tracker.cancel;
		return redraw;
	}

	/* --------------------------------------------------------- bracelet */

	function renderBracelet(root) {
		var wristId = uid('wrist'), typeId = uid('wrist-type');
		var panel = el('div', { 'class': 'rbs-panel' });
		panel.innerHTML =
			'<h2 class="rbs-h">Find your bracelet size</h2>' +
			'<p class="rbs-muted">Wrap a string or tape snugly around your wrist just below the wrist bone, then measure it.</p>' +
			'<div class="rbs-field"><label for="' + wristId + '">Wrist circumference</label><input type="number" step="0.1" min="3" max="30" class="rbs-wrist-val" id="' + wristId + '" value="6.5" inputmode="decimal">' +
			'<select class="rbs-wrist-unit" aria-label="Unit"><option value="in">inches</option><option value="cm">cm</option></select></div>' +
			'<div class="rbs-field"><label for="' + typeId + '">Bracelet type</label><select class="rbs-wrist-type" id="' + typeId + '">' +
			'<option value="chain">Chain / link bracelet</option><option value="bangle">Rigid bangle bracelet</option><option value="cuff">Open cuff</option></select></div>' +
			'<div class="rbs-result"></div>';
		var result = $('.rbs-result', panel);

		function calc() {
			var v = parseFloat($('.rbs-wrist-val', panel).value);
			var t = $('.rbs-wrist-type', panel).value;
			if (t === 'bangle') {
				// A rigid bangle has to pass over the folded hand, so the wrist cannot size it.
				result.innerHTML = '<p class="rbs-note"><strong>Rigid bangles are sized by the hand, not the wrist.</strong> A closed bangle has to slide over your folded hand, which is wider than your wrist.</p>' +
					'<p><a class="rbs-btn" href="' + (data.home || '') + '/bangle-size-calculator/">Use the bangle calculator →</a></p>';
				return;
			}
			var input = $('.rbs-wrist-val', panel);
			if (isNaN(v)) { result.innerHTML = badNumber(input) ? commaWarning('16.5') : ''; return; }
			var inch = readWrist() / MM_IN;
			if (!inRange('wrist', inch * MM_IN)) { result.innerHTML = rangeWarning('a wrist (10–28 cm / 4–11 in around)', 'cm / inch', looksLikeComma(input, 'wrist', inch * MM_IN), '16.5'); return; }
			var add = t === 'chain' ? [0.5, 0.75, 1.25] : [0.25, 0.5, 0.75];
			function both(x) { return fmt(x, 2) + ' in / ' + fmt(x * 2.54, 1) + ' cm'; }
			var rows = [
				['Your wrist', both(inch)],
				['Snug fit', both(inch + add[0])],
				['Comfortable fit (recommended)', both(inch + add[1])],
				['Loose fit', both(inch + add[2])]
			];
			result.innerHTML = '<div class="rbs-big">' + both(inch + add[1]) + '</div>' + resultTable(rows) +
				'<p class="rbs-note">Standard women\'s bracelets are 7 in (17.8 cm); men\'s are 8–8.5 in (20–21.5 cm).</p>';
		}
		var readWrist = convertOnUnitChange($('.rbs-wrist-val', panel), $('.rbs-wrist-unit', panel), function (x, unit) { return unit === 'in' ? x * MM_IN : x * 10; });
		['.rbs-wrist-val', '.rbs-wrist-unit', '.rbs-wrist-type'].forEach(function (s) {
			$(s, panel).addEventListener('input', calc);
			$(s, panel).addEventListener('change', calc);
		});
		root.appendChild(panel);
		calc();
		return function () {};
	}

	/* ------------------------------------------------------------- init */

	function init(container) {
		var mode = container.getAttribute('data-mode') || 'ring';
		// [rbs_sizer system="in"]: a page for India/Pakistan visitors starts in India sizes unless the visitor picked a system.
		var sys0 = container.getAttribute('data-system');
		if (sys0 && SYSTEMS[sys0] && !load(SYSTEM_KEY)) { ringSystem = sys0; }
		var method = container.getAttribute('data-method') || '';
		var body = $('.rbs-body', container);
		var tabs = container.querySelectorAll('.rbs-tab');
		var redraw = function () {};
		// The steps list is server-rendered (inc/shortcodes.php) so nothing shifts on load; build it only if missing.
		var steps = $('.rbs-steps', container);
		if (!steps) {
			steps = el('ol', { 'class': 'rbs-steps' }, '<li>Calibrate</li><li>Match</li><li>Your size</li>');
			container.insertBefore(steps, body);
		}

		function mount(m) {
			if (redraw.cancel) { redraw.cancel(); } // the old tool is gone: drop its pending event
			body.innerHTML = '';
			tabs.forEach(function (t) { t.setAttribute('aria-selected', t.getAttribute('data-tab') === m ? 'true' : 'false'); });
			steps.classList.toggle('rbs-hidden', m === 'bracelet');
			if (m === 'bracelet') {
				redraw = renderBracelet(body);
				return;
			}
			renderCalibration(body, function () {
				body.querySelectorAll('.rbs-approx').forEach(function (n) { n.remove(); });
				redraw();
			});
			redraw = m === 'bangle' ? renderBangle(body) : renderRing(body, m === mode ? method : '');
			setStep(body, calibrated ? 2 : 1);
		}
		tabs.forEach(function (t) {
			t.addEventListener('click', function () { mount(t.getAttribute('data-tab')); });
		});
		if (askName && mode !== 'bracelet') {
			var what = mode === 'bangle' ? 'bangle' : 'ring';
			steps.parentNode.insertBefore(el('p', { 'class': 'rbs-asked', role: 'note' },
				'<strong>' + escHtml(askName) + ' asked for your ' + what + ' size.</strong> Follow the 3 steps below, then tap <em>Send my size to ' + escHtml(askName) + '</em> under your result.'), steps);
			track('rbs_ask_landing', { rbs_kind: what });
		}
		mount(mode);
		body.classList.remove('rbs-pending'); // reserved height no longer needed once the tool is drawn
		onScale(function () { redraw(); });
	}

	function boot() {
		document.querySelectorAll('.rbs').forEach(init);
		checkZoom();
	}
	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', boot);
	} else {
		boot();
	}
})();
