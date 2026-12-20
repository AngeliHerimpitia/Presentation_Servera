(() => {
    'use strict';

    // 1. Lien actif selon la section en haut de l'écran
    const links = [...document.querySelectorAll('.tabs a')];
    const linkById = new Map(links.map((a) => [a.getAttribute('href').slice(1), a]));
    const sections = links.map((a) => document.getElementById(a.getAttribute('href').slice(1))).filter(Boolean);
    const tabsBar = document.querySelector('.tabs');
    let locked = false; // après un clic, on garde l'onglet choisi jusqu'au prochain défilement manuel

    const setCurrent = (id) => {
        links.forEach((a) => {
            if (linkById.get(id) !== a) return a.removeAttribute('aria-current');
            a.setAttribute('aria-current', 'true');
            const t = tabsBar.getBoundingClientRect();
            const r = a.getBoundingClientRect();
            if (r.left < t.left) tabsBar.scrollBy({ left: r.left - t.left - 16 });
            else if (r.right > t.right) tabsBar.scrollBy({ left: r.right - t.right + 16 });
        });
    };

    let ticking = false;
    const update = () => {
        ticking = false;
        if (locked) return;
        const offset = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
        let current = sections[0];
        sections.forEach((s) => { if (s.getBoundingClientRect().top <= offset + 40) current = s; });
        if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) current = sections[sections.length - 1];
        setCurrent(current.id);
    };
    window.addEventListener('scroll', () => {
        if (!ticking) { ticking = true; requestAnimationFrame(update); }
    }, { passive: true });
    ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach((type) =>
        window.addEventListener(type, () => { locked = false; }, { passive: true })
    );
    update();

    // 2. Boutons « Copier » des blocs de commandes
    document.querySelectorAll('.copy').forEach((btn) => {
        btn.addEventListener('click', async () => {
            const code = btn.closest('.cmd').querySelector('code').textContent.trim();
            try {
                await navigator.clipboard.writeText(code);
                btn.textContent = 'Copié';
            } catch {
                btn.textContent = 'Copie impossible';
            }
            setTimeout(() => { btn.textContent = 'Copier'; }, 1800);
        });
    });

    // 3. Défilement doux vers les sections (démarrage et arrivée progressifs)
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame = null;

    const stop = () => {
        if (frame) cancelAnimationFrame(frame);
        frame = null;
    };
    ['wheel', 'touchstart', 'keydown'].forEach((type) =>
        window.addEventListener(type, stop, { passive: true })
    );

    const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

    const scrollToTarget = (target) => {
        const offset = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
        const maxY = document.documentElement.scrollHeight - window.innerHeight;
        const endY = Math.min(maxY, Math.max(0, target.getBoundingClientRect().top + window.scrollY - offset));
        const startY = window.scrollY;
        const distance = endY - startY;

        if (reduceMotion.matches || Math.abs(distance) < 2) {
            window.scrollTo(0, endY);
            return;
        }

        const duration = Math.min(1400, Math.max(700, Math.abs(distance) * 0.45));
        const t0 = performance.now();
        stop();
        const step = (now) => {
            const t = Math.min(1, (now - t0) / duration);
            window.scrollTo(0, startY + distance * ease(t));
            frame = t < 1 ? requestAnimationFrame(step) : null;
        };
        frame = requestAnimationFrame(step);
    };

    document.addEventListener('click', (event) => {
        const link = event.target.closest('a[href^="#"]');
        if (!link || event.defaultPrevented || event.metaKey || event.ctrlKey) return;
        const target = document.getElementById(link.getAttribute('href').slice(1));
        if (!target) return;
        event.preventDefault();
        locked = true;
        setCurrent(target.id);
        scrollToTarget(target);
        history.pushState(null, '', link.getAttribute('href'));
    });
    // 4. Ravinala : le nombre de feuilles varie et l'éventail s'étale puis se referme (le tronc reste fixe)
    const art = document.querySelector('.ascii');
    if (art && !reduceMotion.matches) {
        const grid = art.textContent.split('\n');
        const W = Math.max(...grid.map((l) => l.length));
        grid.forEach((l, i) => { grid[i] = l.padEnd(W); });
        const span = grid.map((l) => (l.trim() ? l.trimEnd().length - l.search(/\S/) : 0));
        let pivot = grid.length - 1;
        while (pivot > 0 && span[pivot - 1] <= 24) pivot--;          // première ligne du tronc
        const ref = grid[Math.min(grid.length - 1, pivot + 3)];
        const px = (ref.search(/\S/) + ref.trimEnd().length) / 2;    // axe du tronc
        const CW = 0.55;                                              // largeur d'un caractère / sa hauteur
        art.style.width = W + 'ch';                                   // dimensions fixes : la mise en page ne bouge pas
        art.style.height = grid.length * 1.02 + 'em';
        const clamp = (v) => Math.min(1, Math.max(0, v));
        const SW = 0.2;                                               // largeur angulaire d'une « feuille » (rad)
        const count = [];
        for (let r = 0; r < pivot; r++) for (let c = 0; c < W; c++) {
            const dx = (c - px) * CW, dy = pivot - r;
            if (grid[r][c] !== ' ' && Math.hypot(dx, dy) > 8) {
                const s = Math.floor((Math.atan2(dx, dy) + Math.PI / 2) / SW);
                count[s] = (count[s] || 0) + 1;
            }
        }
        const used = [...count.keys()].filter((i) => count[i] >= 8);
        const leafMin = Math.min(...used), leafMax = Math.max(...used);   // première et dernière feuille du dessin
        const wave = (k) => 0.5 - 0.5 * Math.cos((2 * Math.PI * k) / 6.5);   // 0 = refermées, 1 = ouvertes
        const render = (t) => {
            const rows = grid.slice(pivot);
            const crown = [];
            for (let r = 0; r < pivot; r++) {
                let line = '';
                for (let c = 0; c < W; c++) {
                    const dx = (c - px) * CW, dy = pivot - r, rad = Math.hypot(dx, dy);
                    const grip = Math.min(1, Math.max(0, (rad - 10) / 14));        // 0 près du récepteur (fixe) → 1 loin
                    const fan = 1 - (1 - (0.75 + 0.25 * wave(t - 0.4))) * grip;    // l'éventail ne bouge que loin de la base
                    const ang = Math.atan2(dx, dy) / fan;
                    const sector = Math.floor((ang + Math.PI / 2) / SW);
                    const keep = rad < 10 || sector >= leafMin + Math.round(3 * (1 - wave(t))) &&       // jusqu'à 3 feuilles de moins à gauche…
                                 sector <= leafMax - Math.round(3 * (1 - wave(t - 0.9)));     // … et à droite, une par une
                    const sx = Math.round(px + (rad * Math.sin(ang)) / CW);
                    const sy = Math.round(pivot - rad * Math.cos(ang));
                    line += keep && sy >= 0 && sy < pivot && sx >= 0 && sx < W ? grid[sy][sx] : ' ';
                }
                crown.push(line.trimEnd());
            }
            art.textContent = crown.concat(rows.map((l) => l.trimEnd())).join('\n');
        };

        let visible = true, last = 0;
        const t0 = performance.now();
        new IntersectionObserver((e) => { visible = e[0].isIntersecting; }).observe(art);
        const loop = (now) => {
            requestAnimationFrame(loop);
            if (!visible || document.hidden || now - last < 70) return;   // ~14 images par seconde
            last = now;
            render((now - t0) / 1000);
        };
        render(0);
        requestAnimationFrame(loop);
    }
})();