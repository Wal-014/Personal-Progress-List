import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadScripts } from './load-scripts.js';

function fixture() {
    const document = { activeElement: null, listeners: {}, addEventListener(type, listener, options) { this.listeners[type] = { listener, options }; } };
    const env = loadScripts(['js/config.js', 'js/i18n.js', 'js/utils.js', 'js/components/duration-input.js', 'js/components/number-step.js'], {
        document, Event: class { constructor(type, init) { this.type = type; this.bubbles = init?.bubbles; } }, ui: { lang: 'en' }
    });
    const field = ({ value = '', min = '', max = '', step = '', duration, numeric = true, form = 'fm' } = {}) => {
        const input = { value, min, max, step, name: duration ? duration + '_m' : 'enj', dataset: duration ? { duration } : {}, form: form && { id: form }, events: [],
            matches: selector => selector == '.num input[type=number]' && numeric, dispatchEvent(event) { this.events.push(event); } };
        return input;
    };
    const wheel = (input, deltaY, focused = true) => {
        document.activeElement = focused ? input : null;
        const event = { target: input, deltaY, prevented: false, preventDefault() { this.prevented = true; } };
        document.listeners.wheel.listener(event);
        return event;
    };
    return { ...env, document, field, wheel };
}

test('the wheel listener can cancel the scroll it turns into a step', () => {
    const { document } = fixture();
    assert.equal(document.listeners.wheel.options.passive, false);
});

test('wheel up raises and wheel down lowers a focused number by its step, kept in range and to its decimals', () => {
    const { field, wheel } = fixture();
    const score = field({ value: '9.9', min: '0', max: '10', step: '0.1' });
    assert.equal(wheel(score, -120).prevented, true);
    assert.equal(String(score.value), '10');
    wheel(score, -3);
    assert.equal(String(score.value), '10');
    wheel(score, 120);
    assert.equal(String(score.value), '9.9');
    assert.deepEqual(score.events.map(event => [event.type, event.bubbles]), [['input', true], ['input', true], ['input', true]]);
    const empty = field({ min: '0', step: '1' });
    wheel(empty, 1);
    assert.equal(String(empty.value), '0');
    wheel(empty, -1);
    assert.equal(String(empty.value), '1');
});

test('a focused duration part steps inside its own range and leaves text that is not a number alone', () => {
    const { field, wheel } = fixture();
    const minutes = field({ value: '59', duration: 'tN', numeric: false });
    wheel(minutes, -1);
    assert.equal(minutes.value, '59');
    wheel(minutes, 1);
    assert.equal(minutes.value, '58');
    const typo = field({ value: '5x', duration: 'tN', numeric: false });
    assert.equal(wheel(typo, -1).prevented, true);
    assert.equal(typo.value, '5x');
    assert.equal(typo.events.length, 0);
});

test('the wheel scrolls as usual unless it is over the focused stepped field of the level form', () => {
    const { field, wheel } = fixture();
    const cases = [
        [field({ value: '5' }), -1, false, 'not focused'],
        [field({ value: '5', form: 'wf' }), -1, true, 'another form'],
        [field({ value: '5', form: null }), -1, true, 'outside a form'],
        [field({ value: '5', numeric: false }), -1, true, 'a read-only total or a text field'],
        [field({ value: '5' }), 0, true, 'a sideways wheel']
    ];
    for (const [input, deltaY, focused, label] of cases) {
        const event = wheel(input, deltaY, focused);
        assert.equal(event.prevented, false, label);
        assert.equal(input.value, '5', label);
        assert.equal(input.events.length, 0, label);
    }
});
