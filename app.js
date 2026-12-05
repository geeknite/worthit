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
        resultIcon: document.getElementById('resultIcon'),
        resultTitle: document.getElementById('resultTitle'),
        recommendation: document.getElementById('recommendation'),
        resultExplanation: document.getElementById('resultExplanation'),
        scoreItems: document.getElementById('scoreItems'),
        finalScore: document.getElementById('finalScore')
    };

    // ========================================
    // SLIDER HANDLERS
    // ========================================
    function initSliders() {
        DOM.enjoyment.addEventListener('input', function() {
            DOM.enjoymentValue.textContent = this.value;
        });

        DOM.backlog.addEventListener('input', function() {
            DOM.backlogValue.textContent = this.value;
        });
    }

    // ========================================
    // INPUT VALIDATION
    // ========================================
    const hourFields = [
        [DOM.hoursPlayed, 'hours already played'],
        [DOM.hoursRemaining, 'estimated hours remaining']
    ];

    function clearValidation() {
        DOM.formError.textContent = '';
        for (const [input] of hourFields) {
            input.closest('.input-group').classList.remove('error');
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
            errors.push(`Enter ${name} from 0 to 9999 in half-hour increments.`);
            input.closest('.input-group').classList.add('error');
            input.setAttribute('aria-invalid', 'true');
            input.setAttribute('aria-describedby', 'form-error');
            firstInvalid ??= input;
        }

        if (firstInvalid) {
            DOM.formError.textContent = errors.join(' ');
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
            label: 'Base enjoyment score',
            value: baseScore,
            calculation: `${enjoyment} × ${CONFIG.weights.baseEnjoyment}`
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
                label: 'Time investment modifier',
                value: timeModifier,
                calculation: `${Math.round(investmentRatio * 100)}% invested`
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
                label: 'Long remaining time penalty',
                value: remainingPenalty,
                calculation: `${hoursRemaining}hrs left, enjoyment ${enjoyment}/10`
            });
        }

        // 4. BACKLOG PRESSURE PENALTY
        // Higher backlog = more pressure to move on
        // Scale: backlog 1 = no penalty, backlog 10 = max penalty
        const backlogPenalty = -Math.round(((backlog - 1) / 9) * CONFIG.weights.backlogPenaltyMax);
        breakdown.push({
            label: 'Backlog pressure penalty',
            value: backlogPenalty,
            calculation: `Pressure level: ${backlog}/10`
        });

        // 5. COMPLETIONIST BONUS
        let completionistBonus = 0;
        if (completionist) {
            completionistBonus = CONFIG.weights.completionistBonus;
            breakdown.push({
                label: 'Completionist bonus',
                value: completionistBonus,
                calculation: 'Enabled'
            });
        }

        // CALCULATE FINAL SCORE
        let finalScore = baseScore + timeModifier + remainingPenalty + backlogPenalty + completionistBonus;
        
        // Clamp score between 0 and 100
        finalScore = Math.max(0, Math.min(100, finalScore));

        // DETERMINE RECOMMENDATION
        let recommendation, icon, explanation;
        
        if (finalScore >= CONFIG.thresholds.finish) {
            recommendation = 'FINISH';
            icon = '✅';
            explanation = generateFinishExplanation(inputs, finalScore);
        } else if (finalScore >= CONFIG.thresholds.pause) {
            recommendation = 'PAUSE';
            icon = '⏸️';
            explanation = generatePauseExplanation(inputs, finalScore);
        } else {
            recommendation = 'ABANDON';
            icon = '🚪';
            explanation = generateAbandonExplanation(inputs, finalScore);
        }

        return {
            score: Math.round(finalScore),
            recommendation,
            icon,
            explanation,
            breakdown
        };
    }

    // ========================================
    // EXPLANATION GENERATORS
    // ========================================
    function generateFinishExplanation(inputs, score) {
        const { enjoyment, hoursRemaining, hoursPlayed, completionist } = inputs;
        const explanations = [];

        if (enjoyment >= 8) {
            explanations.push(`You're having a great time (${enjoyment}/10 enjoyment).`);
        } else if (enjoyment >= 6) {
            explanations.push(`You're enjoying this reasonably well (${enjoyment}/10).`);
        }

        if (hoursPlayed > hoursRemaining) {
            explanations.push(`You're past the halfway point — the finish line is closer than the start.`);
        }

        if (completionist) {
            explanations.push(`As a completionist, you'll appreciate the closure.`);
        }

        if (hoursRemaining <= 5) {
            explanations.push(`With only ~${hoursRemaining} hours left, you're almost there.`);
        }

        explanations.push(`Finishing this game will likely feel rewarding.`);

        return explanations.join(' ');
    }

    function generatePauseExplanation(inputs, score) {
        const { enjoyment, hoursRemaining, backlog } = inputs;
        const explanations = [];

        explanations.push(`Your situation is balanced — neither strongly for nor against finishing.`);

        if (enjoyment >= 5 && enjoyment <= 7) {
            explanations.push(`You're having an okay time, but nothing exceptional.`);
        }

        if (backlog >= 5) {
            explanations.push(`Your backlog is calling, but this game isn't a lost cause.`);
        }

        if (hoursRemaining > 15) {
            explanations.push(`There's still significant time investment ahead.`);
        }

        explanations.push(`Consider taking a break and revisiting later — you might return with fresh enthusiasm, or realize you don't miss it.`);

        return explanations.join(' ');
    }

    function generateAbandonExplanation(inputs, score) {
        const { enjoyment, hoursRemaining, backlog, hoursPlayed } = inputs;
        const explanations = [];

        if (enjoyment <= 4) {
            explanations.push(`With enjoyment at ${enjoyment}/10, you're not having much fun.`);
        }

        if (hoursRemaining > 20) {
            explanations.push(`There are still ${hoursRemaining}+ hours ahead — that's a lot of time for something you're not enjoying.`);
        }

        if (backlog >= 7) {
            explanations.push(`Your backlog is substantial, and there are probably games you'd enjoy more.`);
        }

        if (hoursPlayed > 0) {
            explanations.push(`The ${hoursPlayed} hours you've played aren't wasted — they taught you what you don't want.`);
        }

        explanations.push(`Life's too short for mediocre games. Move on without guilt.`);

        return explanations.join(' ');
    }

    // ========================================
    // DISPLAY RESULTS
    // ========================================
    function displayResults(result) {
        // Update recommendation text
        DOM.recommendation.textContent = result.recommendation;
        DOM.recommendation.className = 'recommendation ' + result.recommendation.toLowerCase();

        // Update icon
        DOM.resultIcon.textContent = result.icon;

        // Update explanation
        DOM.resultExplanation.textContent = result.explanation;

        // Update card styling
        DOM.resultCard.className = 'result-card ' + result.recommendation.toLowerCase();

        // Build score breakdown
        DOM.scoreItems.innerHTML = result.breakdown.map(item => `
            <div class="score-item">
                <span class="score-item-label">${item.label}</span>
                <span class="score-item-value ${item.value >= 0 ? (item.value > 0 ? 'positive' : 'neutral') : 'negative'}">
                    ${item.value >= 0 ? '+' : ''}${item.value}
                </span>
            </div>
        `).join('');

        // Update final score
        DOM.finalScore.textContent = result.score;

        // Show result section
        DOM.resultSection.classList.remove('hidden');
    }

    // ========================================
    // EVENT HANDLERS
    // ========================================
    function calculateFromForm() {
        return calculateDecision({
            hoursPlayed: DOM.hoursPlayed.valueAsNumber,
            hoursRemaining: DOM.hoursRemaining.valueAsNumber,
            enjoyment: parseInt(DOM.enjoyment.value, 10),
            backlog: parseInt(DOM.backlog.value, 10),
            completionist: DOM.completionist.checked
        });
    }

    function handleCalculate() {
        if (!validateInputs()) return;

        const result = calculateFromForm();
        displayResults(result);
        updateUrl();
        DOM.resultTitle.focus();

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
        DOM.enjoymentValue.textContent = String(Math.round(e));
        DOM.backlog.value = Math.round(b);
        DOM.backlogValue.textContent = String(Math.round(b));
        DOM.completionist.checked = params.get('c') === '1';

        if (validateInputs()) {
            displayResults(calculateFromForm());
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
            DOM.recommendation.textContent.trim();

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
        DOM.enjoymentValue.textContent = '5';
        DOM.backlog.value = 5;
        DOM.backlogValue.textContent = '5';
        DOM.completionist.checked = false;

        clearValidation();

        // Hide results
        DOM.resultSection.classList.add('hidden');

        try {
            history.replaceState(null, '', location.pathname);
        } catch (e) {}

        DOM.hoursPlayed.focus();
    }

    // ========================================
    // INITIALIZATION
    // ========================================
    function init() {
        initSliders();

        DOM.calculateBtn.addEventListener('click', handleCalculate);
        DOM.resetBtn.addEventListener('click', handleReset);
        DOM.shareBtn.addEventListener('click', handleShare);
        DOM.completionist.addEventListener('change', function() {
            if (DOM.resultSection.classList.contains('hidden')) return;
            if (hourFields.every(([input]) => input.validity.valid)) {
                displayResults(calculateFromForm());
            }
        });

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
    }

    // Start the app when DOM is ready
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

})();
