import { color } from '../color/index.mjs';
import { colorRegex } from '../utils/color-regex.mjs';
import { floatRegex } from '../utils/float-regex.mjs';
import { sanitize } from '../utils/sanitize.mjs';

/**
 * Non-global copies of the token regexes so test() can use .test()
 * (no match array, stops at the first token) without lastIndex state.
 */
const hasFloat = /*@__PURE__*/ new RegExp(floatRegex.source);
const hasColor = /*@__PURE__*/ new RegExp(colorRegex.source, "i");
function test(v) {
    return (isNaN(v) &&
        typeof v === "string" &&
        (hasFloat.test(v) || hasColor.test(v)));
}
const NUMBER_TOKEN = "number";
const COLOR_TOKEN = "color";
const VAR_TOKEN = "var";
const VAR_FUNCTION_TOKEN = "var(";
const SPLIT_TOKEN = "${}";
// Token matching is done with linear character scans instead of regular
// expressions, avoiding polynomial backtracking on malformed input.
function isWhitespace(char) {
    return char === " " || char === "\t" || char === "\n" || char === "\r" || char === "\f" || char === "\v";
}
function isWordOrDash(char) {
    return (char >= "a" && char <= "z") || (char >= "A" && char <= "Z") || (char >= "0" && char <= "9") || char === "_" || char === "-";
}
function isLetter(char) {
    return (char >= "a" && char <= "z") || (char >= "A" && char <= "Z");
}
function isHexDigit(char) {
    return (char >= "0" && char <= "9") || (char >= "a" && char <= "f") || (char >= "A" && char <= "F");
}
function isDigit(char) {
    return char >= "0" && char <= "9";
}
function matchCssVarPrefix(input, index) {
    if (input.slice(index, index + 3).toLowerCase() !== "var")
        return false;
    let i = index + 3;
    while (i < input.length && isWhitespace(input.charAt(i)))
        i += 1;
    if (input.charAt(i) !== "(")
        return false;
    i += 1;
    while (i < input.length && isWhitespace(input.charAt(i)))
        i += 1;
    if (input.charAt(i) !== "-" || input.charAt(i + 1) !== "-")
        return false;
    return isWordOrDash(input.charAt(i + 2));
}
function matchHexColor(input, index) {
    let i = index + 1;
    while (i < input.length && i - (index + 1) < 8 && isHexDigit(input.charAt(i)))
        i += 1;
    if (i - (index + 1) < 3)
        return null;
    return input.slice(index, i);
}
function matchColorFunction(input, index, lastCloseParen) {
    if (lastCloseParen < index)
        return null;
    const head = input.slice(index, index + 5).toLowerCase();
    let openLen = 4;
    if (!head.startsWith("rgb(") && !head.startsWith("hsl(")) {
        if (!head.startsWith("rgba(") && !head.startsWith("hsla("))
            return null;
        openLen = 5;
    }
    const close = input.indexOf(")", index + openLen);
    if (close === -1)
        return null;
    return input.slice(index, close + 1);
}
function matchNumberToken(input, index) {
    let i = index;
    if (input.charAt(i) === "-")
        i += 1;
    if (isDigit(input.charAt(i))) {
        while (i < input.length && isDigit(input.charAt(i)))
            i += 1;
        if (input.charAt(i) === "." && isDigit(input.charAt(i + 1))) {
            i += 1;
            while (i < input.length && isDigit(input.charAt(i)))
                i += 1;
        }
    }
    else if (input.charAt(i) === "." && isDigit(input.charAt(i + 1))) {
        i += 1;
        while (i < input.length && isDigit(input.charAt(i)))
            i += 1;
    }
    else {
        return null;
    }
    // Original negative lookahead: (?![a-z]*\() with /i.
    let look = i;
    while (look < input.length && isLetter(input.charAt(look)))
        look += 1;
    if (input.charAt(look) === "(")
        return null;
    return input.slice(index, i);
}
function findMatchingParen(input, openIndex) {
    let depth = 0;
    for (let i = openIndex; i < input.length; i += 1) {
        const char = input.charAt(i);
        if (char === "(") {
            depth += 1;
        }
        else if (char === ")") {
            depth -= 1;
            if (depth === 0)
                return i;
        }
    }
    return -1;
}
/**
 * Linear tokenisation of CSS complex values. Replaces every token with the
 * value returned by `replacer`, mirroring `String.prototype.replace` with a
 * global regular expression.
 */
function replaceComplexTokens(input, replacer) {
    const lastCloseParen = input.lastIndexOf(")");
    let output = "";
    let index = 0;
    while (index < input.length) {
        const char = input.charAt(index);
        let token = null;
        if (char === "v" || char === "V") {
            if (matchCssVarPrefix(input, index)) {
                const open = input.indexOf("(", index);
                const close = open >= 0 ? findMatchingParen(input, open) : -1;
                if (close !== -1)
                    token = input.slice(index, close + 1);
            }
        }
        else if (char === "#") {
            token = matchHexColor(input, index);
        }
        else if (char === "r" || char === "R" || char === "h" || char === "H") {
            token = matchColorFunction(input, index, lastCloseParen);
        }
        else if (char === "-" || char === "." || isDigit(char)) {
            token = matchNumberToken(input, index);
        }
        if (token !== null) {
            output += replacer(token);
            index += token.length;
        }
        else {
            output += char;
            index += 1;
        }
    }
    return output;
}
/**
 * Whether analyseComplexValue(value) would find any values, without
 * tokenising the string. CSS variables are resolved before this is
 * used, so it's enough to look for a number or a color.
 */
function hasComplexValues(value) {
    const asString = value.toString();
    return hasFloat.test(asString) || hasColor.test(asString);
}
function analyseComplexValue(value) {
    const originalValue = value.toString();
    const values = [];
    const indexes = {
        color: [],
        number: [],
        var: [],
    };
    const types = [];
    let i = 0;
    const tokenised = replaceComplexTokens(originalValue, (parsedValue) => {
        if (color.test(parsedValue)) {
            indexes.color.push(i);
            types.push(COLOR_TOKEN);
            values.push(color.parse(parsedValue));
        }
        else if (parsedValue.startsWith(VAR_FUNCTION_TOKEN)) {
            indexes.var.push(i);
            types.push(VAR_TOKEN);
            values.push(parsedValue);
        }
        else {
            indexes.number.push(i);
            types.push(NUMBER_TOKEN);
            values.push(parseFloat(parsedValue));
        }
        ++i;
        return SPLIT_TOKEN;
    });
    const split = tokenised.split(SPLIT_TOKEN);
    return { values, split, indexes, types };
}
function parseComplexValue(v) {
    return analyseComplexValue(v).values;
}
function buildTransformer({ split, types }) {
    const numSections = split.length;
    return (v) => {
        let output = "";
        for (let i = 0; i < numSections; i++) {
            output += split[i];
            if (v[i] !== undefined) {
                const type = types[i];
                if (type === NUMBER_TOKEN) {
                    output += sanitize(v[i]);
                }
                else if (type === COLOR_TOKEN) {
                    output += color.transform(v[i]);
                }
                else {
                    output += v[i];
                }
            }
        }
        return output;
    };
}
function createTransformer(source) {
    return buildTransformer(analyseComplexValue(source));
}
const convertNumbersToZero = (v) => typeof v === "number" ? 0 : color.test(v) ? color.getAnimatableNone(v) : v;
/**
 * Convert a parsed value to its zero equivalent, but preserve numbers
 * that act as divisors in CSS calc() expressions.
 *
 * analyseComplexValue extracts numbers from CSS strings and puts the
 * surrounding text into a `split` template array. For example:
 *   "calc(var(--gap) / 5)"  →  values: [var(--gap), 5]
 *                               split:  ["calc(", " / ", ")"]
 *
 * When building a zero-equivalent for animation, naively zeroing all
 * numbers turns the divisor into 0 → "calc(var(--gap) / 0)" → NaN.
 * We detect this by checking whether the text preceding a number
 * (split[i]) ends with "/" — the CSS calc division operator.
 */
const convertToZero = (value, splitBefore) => {
    if (typeof value === "number") {
        return splitBefore?.trim().endsWith("/") ? value : 0;
    }
    return convertNumbersToZero(value);
};
function getAnimatableNone(v) {
    const info = analyseComplexValue(v);
    const transformer = buildTransformer(info);
    return transformer(info.values.map((value, i) => convertToZero(value, info.split[i])));
}
const complex = {
    test,
    parse: parseComplexValue,
    createTransformer,
    getAnimatableNone,
};

export { analyseComplexValue, buildTransformer, complex, hasComplexValues };
//# sourceMappingURL=index.mjs.map
