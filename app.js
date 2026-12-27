/**
 * Is It Worth Finishing? - Decision Engine
 * ==========================================
 * A deterministic, explainable algorithm for game completion decisions.
 * 
 * ALGORITHM OVERVIEW:
 * ------------------
 * The algorithm calculates a "Worth Score" from 0-100 based on weighted factors.
 * 
 * Base Score: Enjoyment level (1-10) × 10 = 10-100 base points
 * 
 * Modifiers:
 * - Time Investment Ratio: Adjusts based on hours played vs remaining
 * - Backlog Pressure: Reduces score based on waiting games
 * - Completionist Mode: Adds bonus points for those who need closure
 * 
 * Thresholds:
 * - Score >= 65: FINISH
 * - Score 35-64: PAUSE
 * - Score < 35: ABANDON
 * 
 * Copyright 2026 worthit.geeknite.com - All Rights Reserved
 */

(function() {
    'use strict';

    // ========================================
    // CONFIGURATION
    // ========================================
    const CONFIG = {
        thresholds: {
            finish: 65,
            pause: 35
        },
        weights: {
            baseEnjoyment: 10,           // Enjoyment × this = base score
            backlogPenaltyMax: 25,       // Max penalty from backlog
            timeInvestmentBonus: 10,     // Max bonus for sunk time
            completionistBonus: 15,      // Bonus for completionist mode
            remainingTimepenalty: 15     // Max penalty for long remaining time
        }
    };

    // ========================================
    // DOM ELEMENTS
    // ========================================
    const DOM = {
        hoursPlayed: document.getElementById('hoursPlayed'),
        hoursRemaining: document.getElementById('hoursRemaining'),
        enjoyment: document.getElementById('enjoyment'),
        enjoymentValue: document.getElementById('enjoymentValue'),
        backlog: document.getElementById('backlog'),
        backlogValue: document.getElementById('backlogValue'),
        completionist: document.getElementById('completionist'),
        formError: document.getElementById('form-error'),
        calculateBtn: document.getElementById('calculateBtn'),
        resetBtn: document.getElementById('resetBtn'),
        shareBtn: document.getElementById('shareBtn'),
        resultSection: document.getElementById('resultSection'),
        resultCard: document.getElementById('resultCard'),
        resultTitle: document.getElementById('resultTitle'),
        recommendation: document.getElementById('recommendation'),
        resultExplanation: document.getElementById('resultExplanation'),
        scoreItems: document.getElementById('scoreItems'),
        scaleMarker: document.getElementById('scaleMarker'),
        tipping: document.getElementById('tipping'),
        finalScore: document.getElementById('finalScore')
    };

    // ========================================
    // SLIDER HANDLERS
    // ========================================
    const ENJOYMENT_WORDS = ['Miserable', 'Dull', 'Boring', 'Meh', 'Okay', 'Decent', 'Good', 'Great', 'Fantastic', 'Loving it'];
    const BACKLOG_WORDS = ['Silent', 'Barely', 'A little', 'Some', 'Steady', 'Growing', 'Loud', 'Very loud', 'Shouting', 'Deafening'];

    function paintSlider(input, output, words) {
        const v = Number(input.value);
        const strong = document.createElement('b');
        strong.textContent = v + '/10';
        output.replaceChildren(words[v - 1] + ' ', strong);
        input.setAttribute('aria-valuetext', `${v} out of 10, ${words[v - 1].toLowerCase()}`);
        input.style.setProperty('--pct', ((v - 1) / 9) * 100 + '%');
    }

    function paintSliders() {
        paintSlider(DOM.enjoyment, DOM.enjoymentValue, ENJOYMENT_WORDS);
        paintSlider(DOM.backlog, DOM.backlogValue, BACKLOG_WORDS);
    }

    // ========================================
    // INPUT VALIDATION
    // ========================================
    const hourFields = [
        [DOM.hoursPlayed, 'the hours played'],
        [DOM.hoursRemaining, 'the hours left']
    ];

    function clearValidation() {
        DOM.formError.textContent = '';
        for (const [input] of hourFields) {
            input.closest('.field').classList.remove('error');
            input.removeAttribute('aria-invalid');
            input.removeAttribute('aria-describedby');
        }
    }

    function validateInputs() {
        clearValidation();
        const errors = [];
        let firstInvalid;

        for (const [input, name] of hourFields) {
            if (input.validity.valid) continue;
            errors.push(name);
            input.closest('.field').classList.add('error');
            input.setAttribute('aria-invalid', 'true');
            input.setAttribute('aria-describedby', 'form-error');
            firstInvalid ??= input;
        }

        if (firstInvalid) {
            DOM.formError.textContent = `Enter ${errors.join(' and ')}: 0 to 9999, half hours allowed.`;
            firstInvalid.focus();
        }
        return !firstInvalid;
    }

    // ========================================
    // DECISION ALGORITHM
    // ========================================
    function calculateDecision(inputs) {
        const { hoursPlayed, hoursRemaining, enjoyment, backlog, completionist } = inputs;
        const breakdown = [];
        
        // 1. BASE SCORE: Enjoyment level (10-100)
        const baseScore = enjoyment * CONFIG.weights.baseEnjoyment;
        breakdown.push({
            label: 'Enjoyment',
            value: baseScore,
            calculation: `${enjoyment} out of 10`
        });

        // 2. TIME INVESTMENT MODIFIER
        // If you've invested significant time, slight bonus (sunk cost awareness)
        // If remaining time is huge compared to played, slight penalty
        let timeModifier = 0;
        const totalTime = hoursPlayed + hoursRemaining;
        
        if (totalTime > 0) {
            const investmentRatio = hoursPlayed / totalTime;
            // More time invested = small bonus (up to +10)
            timeModifier = Math.round((investmentRatio - 0.5) * CONFIG.weights.timeInvestmentBonus * 2);
            
            breakdown.push({
                label: 'Progress',
                value: timeModifier,
                calculation: `${Math.round(investmentRatio * 100)}% of the way through`
            });
        }

        // 3. REMAINING TIME PENALTY
        // Long remaining time with low enjoyment = bigger penalty
        let remainingPenalty = 0;
        if (hoursRemaining > 20 && enjoyment < 6) {
            // Scale penalty: more hours remaining + lower enjoyment = higher penalty
            const hoursFactor = Math.min(hoursRemaining / 50, 1); // Max out at 50 hours
            const enjoymentFactor = (6 - enjoyment) / 5; // Higher when enjoyment is lower
            remainingPenalty = -Math.round(hoursFactor * enjoymentFactor * CONFIG.weights.remainingTimepenalty);
            
            breakdown.push({
                label: 'Long road ahead',
                value: remainingPenalty,
                calculation: `${hoursRemaining} hours left and not much fun`
            });
        }

        // 4. BACKLOG PRESSURE PENALTY
        // Higher backlog = more pressure to move on
        // Scale: backlog 1 = no penalty, backlog 10 = max penalty
        const backlogPenalty = -Math.round(((backlog - 1) / 9) * CONFIG.weights.backlogPenaltyMax);
        breakdown.push({
            label: 'Backlog',
            value: backlogPenalty,
            calculation: `Calling at ${backlog} out of 10`
        });

        // 5. COMPLETIONIST BONUS
        let completionistBonus = 0;
        if (completionist) {
            completionistBonus = CONFIG.weights.completionistBonus;
            breakdown.push({
                label: 'Completionist',
                value: completionistBonus,
                calculation: 'You want the credits'
            });
        }

        // CALCULATE FINAL SCORE
        let finalScore = baseScore + timeModifier + remainingPenalty + backlogPenalty + completionistBonus;
        
        // Clamp score between 0 and 100
        finalScore = Math.max(0, Math.min(100, finalScore));

        // DETERMINE RECOMMENDATION
        let recommendation, explanation;
        
        if (finalScore >= CONFIG.thresholds.finish) {
            recommendation = 'FINISH';
            explanation = generateFinishExplanation(inputs, finalScore);
        } else if (finalScore >= CONFIG.thresholds.pause) {
            recommendation = 'PAUSE';
            explanation = generatePauseExplanation(inputs, finalScore);
        } else {
            recommendation = 'ABANDON';
            explanation = generateAbandonExplanation(inputs, finalScore);
        }

        return {
            score: Math.round(finalScore),
            recommendation,
            explanation,
            breakdown
        };
    }

    // ========================================
    // EXPLANATION GENERATORS
    // ========================================
    function hours(n) {
        return n === 1 ? '1 hour' : `${n} hours`;
    }

    function generateFinishExplanation(inputs, score) {
        const { enjoyment, hoursRemaining, hoursPlayed, completionist } = inputs;
        const explanations = [];

        if (enjoyment >= 8) {
            explanations.push(`You're having a great time (${enjoyment}/10 enjoyment).`);
        } else if (enjoyment >= 6) {
            explanations.push(`You're enjoying this reasonably well (${enjoyment}/10).`);
        }

        if (hoursPlayed > hoursRemaining) {
            explanations.push(`You're past the halfway point, so the finish line is closer than the start.`);
        }

        if (completionist) {
            explanations.push(`As a completionist, you'll appreciate the closure.`);
        }

        if (hoursRemaining <= 5) {
            explanations.push(hoursRemaining > 0 ? `With about ${hours(hoursRemaining)} left, you're almost there.` : `There is nothing left to play, so go see the ending.`);
        }

        explanations.push(`Finishing this game will likely feel rewarding.`);

        return explanations.join(' ');
    }

    function generatePauseExplanation(inputs, score) {
        const { enjoyment, hoursRemaining, backlog } = inputs;
        const explanations = [];

        explanations.push(`It could go either way.`);

        if (enjoyment >= 5 && enjoyment <= 7) {
            explanations.push(`You're having an okay time, but nothing exceptional.`);
        }

        if (backlog >= 5) {
            explanations.push(`Your backlog is calling, but this game isn't a lost cause.`);
        }

        if (hoursRemaining > 15) {
            explanations.push(`There is still a good stretch ahead.`);
        }

        explanations.push(`Take a break and see if you miss it. If you don't, you have your answer.`);

        return explanations.join(' ');
    }

    function generateAbandonExplanation(inputs, score) {
        const { enjoyment, hoursRemaining, backlog, hoursPlayed } = inputs;
        const explanations = [];

        if (enjoyment <= 4) {
            explanations.push(`With enjoyment at ${enjoyment}/10, you're not having much fun.`);
        }

        if (hoursRemaining > 20) {
            explanations.push(`Another ${hours(hoursRemaining)} is a lot of time for something you're not enjoying.`);
        }

        if (backlog >= 7) {
            explanations.push(`Your backlog is substantial, and there are probably games you'd enjoy more.`);
        }

        if (hoursPlayed > 0) {
            explanations.push(`The ${hours(hoursPlayed)} you've played are spent either way.`);
        }

        explanations.push(`Move on without guilt.`);

        return explanations.join(' ');
    }

    // ========================================
    // DISPLAY RESULTS
    // ========================================
    const VERDICTS = { FINISH: 'Finish it', PAUSE: 'Pause it', ABANDON: 'Drop it' };

    // The nearest slider position, in each direction, that flips the verdict.
    function findTippingPoints(inputs, current) {
        const found = [];
        for (const [key, phrase] of [['enjoyment', 'If you enjoyed it at'], ['backlog', 'If your backlog called at']]) {
            for (const step of [1, -1]) {
                for (let v = inputs[key] + step; v >= 1 && v <= 10; v += step) {
                    const verdict = calculateDecision({ ...inputs, [key]: v }).recommendation;
                    if (verdict === current) continue;
                    found.push({ distance: Math.abs(v - inputs[key]), phrase, v, verdict });
                    break;
                }
            }
        }
        return found.sort((a, b) => a.distance - b.distance).slice(0, 2);
    }

    function el(tag, className, ...children) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        node.append(...children);
        return node;
    }

    function displayResults(inputs, result) {
        const verdict = VERDICTS[result.recommendation];
        // The word is a live region: only touch it when it changes, or dragging a
        // slider makes a screen reader repeat the same verdict.
        if (DOM.recommendation.textContent !== verdict) DOM.recommendation.textContent = verdict;
        DOM.resultCard.className = 'panel result-card ' + result.recommendation.toLowerCase();
        DOM.finalScore.textContent = result.score;
        DOM.scaleMarker.style.setProperty('--score', result.score + '%');
        DOM.resultExplanation.textContent = result.explanation;

        DOM.scoreItems.replaceChildren(...result.breakdown.map(item => {
            const bar = el('i');
            bar.style.width = Math.abs(item.value) + '%';
            const track = el('span', 'score-bar' + (item.value < 0 ? ' negative-bar' : ''), ...(item.value ? [bar] : []));
            track.setAttribute('aria-hidden', 'true');
            const sign = item.value > 0 ? '+' : item.value < 0 ? '\u2212' : '';
            const tone = item.value > 0 ? ' positive' : item.value < 0 ? ' negative' : '';
            return el('div', 'score-item',
                el('span', 'score-item-label', item.label, el('small', '', item.calculation)),
                track,
                el('span', 'score-item-value' + tone, sign + Math.abs(item.value)));
        }));

        const tips = findTippingPoints(inputs, result.recommendation);
        DOM.tipping.replaceChildren(...(tips.length
            ? tips.map(t => el('li', '', `${t.phrase} ${t.v}/10: `, el('b', '', VERDICTS[t.verdict].toLowerCase()), '.'))
            : [el('li', '', 'No single slider flips this one. It is a clear call.')]));
    }

    function showEmpty() {
        DOM.resultCard.className = 'panel result-card is-empty';
        DOM.recommendation.textContent = 'Waiting for your hours';
    }

    function hasResult() {
        return !DOM.resultCard.classList.contains('is-empty');
    }

    // ========================================
    // EVENT HANDLERS
    // ========================================
    function showFromForm() {
        const inputs = {
            hoursPlayed: DOM.hoursPlayed.valueAsNumber,
            hoursRemaining: DOM.hoursRemaining.valueAsNumber,
            enjoyment: parseInt(DOM.enjoyment.value, 10),
            backlog: parseInt(DOM.backlog.value, 10),
            completionist: DOM.completionist.checked
        };
        const result = calculateDecision(inputs);
        displayResults(inputs, result);
        return result;
    }

    // Once there is a verdict on screen, every change updates it in place.
    function handleInput() {
        paintSliders();
        if (!hasResult()) return;
        if (hourFields.every(([input]) => input.validity.valid)) {
            clearValidation();
            showFromForm();
            updateUrl();
        }
    }

    function handleExample(e) {
        const [p, r, enjoyment, backlog, c] = e.currentTarget.dataset.example.split(',');
        DOM.hoursPlayed.value = p;
        DOM.hoursRemaining.value = r;
        DOM.enjoyment.value = enjoyment;
        DOM.backlog.value = backlog;
        DOM.completionist.checked = c === '1';
        clearValidation();
        paintSliders();
        showFromForm();
        updateUrl();
        revealResult();
    }

    // On a phone the verdict sits below the form.
    function revealResult() {
        const top = DOM.resultSection.getBoundingClientRect().top;
        if (top > window.innerHeight * 0.6) {
            window.scrollTo(0, window.scrollY + top - 12);
        }
    }

    function handleCalculate() {
        if (!validateInputs()) return;

        const result = showFromForm();
        updateUrl();
        revealResult();
        DOM.resultTitle.focus({ preventScroll: true });

        // Analytics placeholder (ready for Google Analytics, Plausible, etc.)
        if (typeof gtag !== 'undefined') {
            gtag('event', 'calculate_decision', {
                'event_category': 'engagement',
                'event_label': result.recommendation,
                'value': result.score
            });
        }
    }

    // ========================================
    // SHARING (inputs encoded in the URL query)
    // ========================================
    function buildShareUrl() {
        const params = new URLSearchParams({
            p: DOM.hoursPlayed.value,
            r: DOM.hoursRemaining.value,
            e: DOM.enjoyment.value,
            b: DOM.backlog.value,
            c: DOM.completionist.checked ? '1' : '0'
        });
        return location.origin + location.pathname + '?' + params.toString();
    }

    function updateUrl() {
        try {
            history.replaceState(null, '', buildShareUrl());
        } catch (e) {
            // replaceState can be blocked (e.g. file://); sharing still works
        }
    }

    function readNumber(params, key, min, max) {
        const raw = params.get(key);
        if (raw === null || raw.trim() === '') return null;
        const n = Number(raw);
        return isFinite(n) && n >= min && n <= max ? n : null;
    }

    function loadFromUrl() {
        const params = new URLSearchParams(location.search);
        const p = readNumber(params, 'p', 0, 9999);
        const r = readNumber(params, 'r', 0, 9999);
        const e = readNumber(params, 'e', 1, 10);
        const b = readNumber(params, 'b', 1, 10);
        if (p === null || r === null || e === null || b === null) return;

        DOM.hoursPlayed.value = p;
        DOM.hoursRemaining.value = r;
        DOM.enjoyment.value = Math.round(e);
        DOM.backlog.value = Math.round(b);
        DOM.completionist.checked = params.get('c') === '1';

        if (validateInputs()) {
            showFromForm();
            revealResult();
        }
    }

    function showCopied() {
        const original = DOM.shareBtn.textContent;
        DOM.shareBtn.textContent = 'Link copied';
        setTimeout(function() {
            DOM.shareBtn.textContent = original;
        }, 2000);
    }

    function copyLink(url) {
        if (!navigator.clipboard || !navigator.clipboard.writeText) return;
        navigator.clipboard.writeText(url).then(showCopied).catch(function() {});
    }

    function handleShare() {
        const url = buildShareUrl();
        const text = 'Is it worth finishing this game? My verdict: ' +
            DOM.recommendation.textContent.trim().toLowerCase() + '.';

        if (navigator.share) {
            navigator.share({
                title: 'Is It Worth Finishing?',
                text: text,
                url: url
            }).catch(function(err) {
                // Dialog closed by the user: do not touch the clipboard
                if (err && err.name === 'AbortError') return;
                copyLink(url);
            });
        } else {
            copyLink(url);
        }
    }

    function handleReset() {
        // Reset form
        DOM.hoursPlayed.value = '';
        DOM.hoursRemaining.value = '';
        DOM.enjoyment.value = 5;
        DOM.backlog.value = 5;
        DOM.completionist.checked = false;

        clearValidation();

        paintSliders();
        showEmpty();

        try {
            history.replaceState(null, '', location.pathname);
        } catch (e) {}

        DOM.hoursPlayed.focus();
    }

    // ========================================
    // INITIALIZATION
    // ========================================
    function init() {
        DOM.calculateBtn.addEventListener('click', handleCalculate);
        DOM.resetBtn.addEventListener('click', handleReset);
        DOM.shareBtn.addEventListener('click', handleShare);
        for (const input of [DOM.hoursPlayed, DOM.hoursRemaining, DOM.enjoyment, DOM.backlog, DOM.completionist]) {
            input.addEventListener('input', handleInput);
        }
        document.querySelectorAll('[data-example]').forEach(b => b.addEventListener('click', handleExample));

        // Allow Enter key to trigger calculation
        document.querySelectorAll('input[type="number"]').forEach(input => {
            input.addEventListener('keypress', function(e) {
                if (e.key === 'Enter') {
                    handleCalculate();
                }
            });
        });

        const yearEl = document.getElementById('footer-year');
        if (yearEl) {
            yearEl.textContent = String(new Date().getFullYear());
        }

        loadFromUrl();
        paintSliders();
    }

    // Start the app when DOM is ready
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

})();
