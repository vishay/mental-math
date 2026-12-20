/* Numera — Mental Math Strategy Hint Generator & Tricks Library */
window.Numera = window.Numera || {};

(function (N) {
  function getHint(p) {
    if (!p) return null;
    const { op, a, b, answer, subtype } = p;

    if (op === 'add') return hintAdd(a, b, answer);
    if (op === 'sub') return hintSub(a, b, answer);
    if (op === 'mul') return hintMul(a, b, answer);
    if (op === 'div') return hintDiv(a, b, answer);
    if (op === 'sq') return subtype === 'sqrt' ? hintSqrt(a, answer) : hintSquare(a, answer);
    if (op === 'pct') return hintPct(a, b, answer);
    return { title: 'Direct calculation', steps: [`${p.display} = ${answer}`] };
  }

  function hintAdd(a, b, answer) {
    const big = Math.max(a, b);
    const small = Math.min(a, b);

    // Rounding when one operand ends in 8 or 9
    const remBig = big % 10;
    const remSmall = small % 10;
    if (remSmall >= 8 && small >= 18) {
      const rounded = Math.ceil(small / 10) * 10;
      const diff = rounded - small;
      return {
        title: 'Round up & compensate',
        steps: [
          `Round ${small} up to ${rounded} (+${diff}).`,
          `${big} + ${rounded} = ${big + rounded}.`,
          `Subtract ${diff}: ${big + rounded} − ${diff} = ${answer}.`
        ]
      };
    }
    if (remBig >= 8 && big >= 18) {
      const rounded = Math.ceil(big / 10) * 10;
      const diff = rounded - big;
      return {
        title: 'Round up & compensate',
        steps: [
          `Round ${big} up to ${rounded} (+${diff}).`,
          `${rounded} + ${small} = ${rounded + small}.`,
          `Subtract ${diff}: ${rounded + small} − ${diff} = ${answer}.`
        ]
      };
    }

    // Bridge to next ten for smaller numbers
    if (small < 20 && (big % 10) + small >= 10) {
      const toTen = 10 - (big % 10);
      const rest = small - toTen;
      if (toTen > 0 && rest > 0) {
        return {
          title: 'Bridge to a round ten',
          steps: [
            `Add ${toTen} to reach ${big + toTen}.`,
            `Add the remaining ${rest}: ${big + toTen} + ${rest} = ${answer}.`
          ]
        };
      }
    }

    // Left-to-right place value split
    if (small >= 10) {
      const hundreds = Math.floor(small / 100) * 100;
      const tens = Math.floor((small % 100) / 10) * 10;
      const ones = small % 10;
      const steps = [];
      let cur = big;
      if (hundreds > 0) {
        steps.push(`${cur} + ${hundreds} = ${cur + hundreds}`);
        cur += hundreds;
      }
      if (tens > 0) {
        steps.push(`${cur} + ${tens} = ${cur + tens}`);
        cur += tens;
      }
      if (ones > 0) {
        steps.push(`${cur} + ${ones} = ${cur + ones}`);
      }
      return { title: 'Add left to right', steps };
    }

    return {
      title: 'Quick count up',
      steps: [`Start at ${big} and add ${small} → ${answer}.`]
    };
  }

  function hintSub(a, b, answer) {
    // Close numbers: count up from b to a
    if (a - b <= 15 && b >= 20) {
      const nextTen = Math.ceil(b / 10) * 10;
      if (nextTen > b && nextTen < a) {
        return {
          title: 'Count up from the smaller',
          steps: [
            `${b} → ${nextTen} is +${nextTen - b}.`,
            `${nextTen} → ${a} is +${a - nextTen}.`,
            `Total gap: ${nextTen - b} + ${a - nextTen} = ${answer}.`
          ]
        };
      }
    }

    // Rounding when b ends in 7, 8, or 9
    const rem = b % 10;
    if (rem >= 7 && b >= 17) {
      const rounded = Math.ceil(b / 10) * 10;
      const diff = rounded - b;
      return {
        title: 'Round & add back',
        steps: [
          `Subtract ${rounded} instead of ${b}: ${a} − ${rounded} = ${a - rounded}.`,
          `Add back the ${diff} extra you subtracted: ${a - rounded} + ${diff} = ${answer}.`
        ]
      };
    }

    // Left-to-right subtraction
    if (b >= 10) {
      const hundreds = Math.floor(b / 100) * 100;
      const tens = Math.floor((b % 100) / 10) * 10;
      const ones = b % 10;
      const steps = [];
      let cur = a;
      if (hundreds > 0) {
        steps.push(`${cur} − ${hundreds} = ${cur - hundreds}`);
        cur -= hundreds;
      }
      if (tens > 0) {
        steps.push(`${cur} − ${tens} = ${cur - tens}`);
        cur -= tens;
      }
      if (ones > 0) {
        steps.push(`${cur} − ${ones} = ${cur - ones}`);
      }
      return { title: 'Subtract in chunks', steps };
    }

    // Bridge down to 10
    const overTen = a % 10;
    if (overTen > 0 && b > overTen) {
      return {
        title: 'Bridge down through ten',
        steps: [
          `Subtract ${overTen} to land on ${a - overTen}.`,
          `Subtract the remaining ${b - overTen}: ${a - overTen} − ${b - overTen} = ${answer}.`
        ]
      };
    }

    return {
      title: 'Direct complement',
      steps: [`Think: ${b} + ? = ${a} → ${answer}.`]
    };
  }

  function hintMul(a, b, answer) {
    // Multiply by 11 (two-digit or single)
    if (a === 11 || b === 11) {
      const n = a === 11 ? b : a;
      if (n >= 10 && n <= 99) {
        const d1 = Math.floor(n / 10);
        const d2 = n % 10;
        const mid = d1 + d2;
        if (mid < 10) {
          return {
            title: 'The ×11 sandwich rule',
            steps: [
              `Split digits of ${n}: ${d1} _ ${d2}.`,
              `Put their sum in the middle: ${d1} + ${d2} = ${mid}.`,
              `Result: ${d1}${mid}${d2} = ${answer}.`
            ]
          };
        }
        return {
          title: 'The ×11 rule (with carry)',
          steps: [
            `Sum the digits of ${n}: ${d1} + ${d2} = ${mid}.`,
            `Keep ${mid % 10} in the middle and carry 1 to ${d1}: ${d1 + 1}${mid % 10}${d2} = ${answer}.`
          ]
        };
      }
      return {
        title: 'Multiply by 10, then add once',
        steps: [`${n} × 10 = ${n * 10}.`, `${n * 10} + ${n} = ${answer}.`]
      };
    }

    // Multiply by 5
    if (a === 5 || b === 5) {
      const n = a === 5 ? b : a;
      if (n % 2 === 0) {
        return {
          title: 'Halve & append zero (×5)',
          steps: [`Half of ${n} is ${n / 2}.`, `Multiply by 10: ${n / 2} × 10 = ${answer}.`]
        };
      }
      return {
        title: '×10, then halve (×5)',
        steps: [`${n} × 10 = ${n * 10}.`, `Half of ${n * 10} = ${answer}.`]
      };
    }

    // Multiply by 25
    if (a === 25 || b === 25) {
      const n = a === 25 ? b : a;
      return {
        title: 'Divide by 4, ×100 (×25)',
        steps: [
          `${n} ÷ 4 = ${n / 4}.`,
          `Multiply by 100 → ${answer}.`
        ]
      };
    }

    // Multiply by 9
    if (a === 9 || b === 9) {
      const n = a === 9 ? b : a;
      return {
        title: '×10 minus one copy',
        steps: [`${n} × 10 = ${n * 10}.`, `${n * 10} − ${n} = ${answer}.`]
      };
    }

    // Near 100 (both 88..105)
    if (a >= 85 && a <= 99 && b >= 85 && b <= 99) {
      const da = 100 - a;
      const db = 100 - b;
      return {
        title: 'Near-100 base method',
        steps: [
          `Deficits from 100: ${da} and ${db}.`,
          `Front part: ${a} − ${db} = ${a - db}.`,
          `Back part: ${da} × ${db} = ${String(da * db).padStart(2, '0')} → ${answer}.`
        ]
      };
    }

    // Double-and-half trick (one even, one ends in 5)
    if ((a % 2 === 0 && b % 5 === 0 && b > 5) || (b % 2 === 0 && a % 5 === 0 && a > 5)) {
      const even = a % 2 === 0 ? a : b;
      const five = a % 2 === 0 ? b : a;
      return {
        title: 'Halve & double',
        steps: [
          `Halve ${even} → ${even / 2}, double ${five} → ${five * 2}.`,
          `Much easier: ${even / 2} × ${five * 2} = ${answer}.`
        ]
      };
    }

    // Rounding when one ends in 8 or 9
    const pickRound = (x, y) => {
      const rem = x % 10;
      if (rem >= 8 && x >= 18) {
        const up = Math.ceil(x / 10) * 10;
        const diff = up - x;
        return {
          title: 'Round up & subtract',
          steps: [
            `Treat ${x} as ${up} − ${diff}.`,
            `${up} × ${y} = ${up * y}.`,
            `Subtract ${diff} × ${y} (${diff * y}): ${up * y} − ${diff * y} = ${answer}.`
          ]
        };
      }
      return null;
    };
    const r = pickRound(a, b) || pickRound(b, a);
    if (r) return r;

    // Difference of squares when difference is even and small (e.g. 18 × 22)
    if (Math.abs(a - b) === 2 || Math.abs(a - b) === 4) {
      const mid = (a + b) / 2;
      const d = Math.abs(a - b) / 2;
      return {
        title: 'Difference of squares',
        steps: [
          `Midpoint is ${mid}, distance is ${d}.`,
          `(${mid} − ${d})(${mid} + ${d}) = ${mid}² − ${d}² = ${mid * mid} − ${d * d} = ${answer}.`
        ]
      };
    }

    // Distributive split
    const big = Math.max(a, b);
    const small = Math.min(a, b);
    if (big >= 12) {
      const tens = Math.floor(big / 10) * 10;
      const ones = big % 10;
      if (ones > 0) {
        return {
          title: 'Break & multiply',
          steps: [
            `Split ${big} into ${tens} + ${ones}.`,
            `${tens} × ${small} = ${tens * small}, and ${ones} × ${small} = ${ones * small}.`,
            `Add them: ${tens * small} + ${ones * small} = ${answer}.`
          ]
        };
      }
    }

    // Doubling for 4 or 8
    if (a === 4 || b === 4) {
      const n = a === 4 ? b : a;
      return {
        title: 'Double twice (×4)',
        steps: [`Double ${n} → ${n * 2}.`, `Double again → ${answer}.`]
      };
    }
    if (a === 8 || b === 8) {
      const n = a === 8 ? b : a;
      return {
        title: 'Double three times (×8)',
        steps: [`${n} → ${n * 2} → ${n * 4} → ${answer}.`]
      };
    }

    return {
      title: 'Anchor fact',
      steps: [`Use a known neighbor and adjust: ${a} × ${b} = ${answer}.`]
    };
  }

  function hintDiv(a, b, answer) {
    if (b === 5) {
      return {
        title: 'Double & divide by 10 (÷5)',
        steps: [`Double ${a} → ${a * 2}.`, `Move decimal left: ${a * 2} ÷ 10 = ${answer}.`]
      };
    }
    if (b === 4) {
      return {
        title: 'Halve twice (÷4)',
        steps: [`${a} ÷ 2 = ${a / 2}.`, `${a / 2} ÷ 2 = ${answer}.`]
      };
    }
    if (b === 8) {
      return {
        title: 'Halve three times (÷8)',
        steps: [`${a} → ${a / 2} → ${a / 4} → ${answer}.`]
      };
    }
    if (answer >= 10) {
      const tens = Math.floor(answer / 10) * 10;
      const chunk = tens * b;
      const rem = a - chunk;
      return {
        title: 'Chunk by multiples of 10',
        steps: [
          `Take out ${tens} × ${b} = ${chunk}.`,
          `Leftover: ${a} − ${chunk} = ${rem}.`,
          `${rem} ÷ ${b} = ${rem / b}, so total = ${tens} + ${rem / b} = ${answer}.`
        ]
      };
    }
    return {
      title: 'Flip to multiplication',
      steps: [`Ask: ${b} × ? = ${a}.`, `${b} × ${answer} = ${a}.`]
    };
  }

  function hintSquare(n, answer) {
    if (n >= 15 && n % 10 === 5) {
      const tens = Math.floor(n / 10);
      return {
        title: 'Squares ending in 5',
        steps: [
          `Take the tens digit (${tens}) and multiply by ${tens + 1}: ${tens} × ${tens + 1} = ${tens * (tens + 1)}.`,
          `Always append 25 to the end → ${answer}.`
        ]
      };
    }

    const nearestTen = Math.round(n / 10) * 10;
    const diff = n - nearestTen;
    if (n >= 11 && diff !== 0 && nearestTen > 0) {
      const absD = Math.abs(diff);
      const sign = diff > 0 ? '+' : '−';
      const baseSq = nearestTen * nearestTen;
      const mid = 2 * nearestTen * absD;
      const tail = absD * absD;
      return {
        title: `Expand around ${nearestTen}`,
        steps: [
          `Use (${nearestTen} ${sign} ${absD})² = ${nearestTen}² ${sign} 2·${nearestTen}·${absD} + ${absD}².`,
          `${baseSq} ${sign} ${mid} + ${tail} = ${answer}.`
        ]
      };
    }

    return {
      title: 'Core square',
      steps: [`${n} × ${n} = ${answer}. Worth memorizing!`]
    };
  }

  function hintSqrt(n, answer) {
    const lowTen = Math.floor(answer / 10) * 10;
    const highTen = lowTen + 10;
    const lastDigit = n % 10;
    if (answer >= 10) {
      return {
        title: 'Bracket & match last digit',
        steps: [
          `${n} lies between ${lowTen}² (${lowTen * lowTen}) and ${highTen}² (${highTen * highTen}).`,
          `Because ${n} ends in ${lastDigit}, check candidates ending in matching root digits.`,
          `Verify: ${answer}² = ${n}.`
        ]
      };
    }
    return {
      title: 'Core root',
      steps: [`${answer} × ${answer} = ${n}.`]
    };
  }

  function hintPct(pct, base, answer) {
    if (pct === 50) {
      return { title: '50% = divide by 2', steps: [`${base} ÷ 2 = ${answer}.`] };
    }
    if (pct === 25) {
      return {
        title: '25% = halve twice',
        steps: [`${base} ÷ 2 = ${base / 2}.`, `${base / 2} ÷ 2 = ${answer}.`]
      };
    }
    if (pct === 75) {
      const q = base / 4;
      return {
        title: '75% = base minus 25%',
        steps: [`25% of ${base} is ${q}.`, `${base} − ${q} = ${answer}.`]
      };
    }
    if (pct === 10) {
      return { title: '10% = shift decimal left', steps: [`${base} ÷ 10 = ${answer}.`] };
    }
    if (pct === 5) {
      return {
        title: '5% = half of 10%',
        steps: [`10% of ${base} = ${base / 10}.`, `Half of ${base / 10} = ${answer}.`]
      };
    }
    if (pct === 15) {
      const p10 = base / 10;
      const p5 = p10 / 2;
      return {
        title: '15% = 10% + 5%',
        steps: [`10% of ${base} = ${p10}.`, `5% is half of that = ${p5}.`, `${p10} + ${p5} = ${answer}.`]
      };
    }
    if (pct === 20) {
      const p10 = base / 10;
      return {
        title: '20% = double 10%',
        steps: [`10% of ${base} = ${p10}.`, `Double it: 2 × ${p10} = ${answer}.`]
      };
    }
    if (pct === 30 || pct === 40 || pct === 60 || pct === 80) {
      const mult = pct / 10;
      const p10 = base / 10;
      return {
        title: `${pct}% = ${mult} × 10%`,
        steps: [`10% of ${base} = ${p10}.`, `${mult} × ${p10} = ${answer}.`]
      };
    }
    if (pct === 12) {
      const p10 = base / 10;
      const p1 = base / 100;
      return {
        title: '12% = 10% + 2%',
        steps: [`10% = ${p10}, 1% = ${p1}.`, `${p10} + ${2 * p1} = ${answer}.`]
      };
    }
    return {
      title: 'Split into 10% / 5% / 1%',
      steps: [`Compute ${pct} × ${base} = ${pct * base}.`, `Divide by 100 → ${answer}.`]
    };
  }

  const TRICKS_LIBRARY = [
    {
      id: 'mult11',
      tag: '×',
      title: 'Multiply any 2-digit number by 11',
      summary: 'Pull the two digits apart and drop their sum in the middle. Carry 1 if the sum is 10 or more.',
      formula: 'ab × 11  →  a  (a+b)  b',
      example: {
        q: '53 × 11',
        steps: ['Separate: 5 _ 3', 'Sum digits: 5 + 3 = 8', 'Place in middle → 583']
      }
    },
    {
      id: 'sq5',
      tag: 'x²',
      title: 'Squares ending in 5',
      summary: 'Instant mental squaring for 15, 25, 35… up to 95. Multiply the first digit by one more than itself, then tack on 25.',
      formula: '(n5)²  →  [n × (n+1)] followed by 25',
      example: {
        q: '65²',
        steps: ['First digit n = 6', '6 × 7 = 42', 'Append 25 → 4225']
      }
    },
    {
      id: 'pct15',
      tag: '%',
      title: 'Instant 15% (tip math)',
      summary: 'Never multiply by 0.15 in your head. Take 10% by shifting the decimal, halve it for 5%, and add them together.',
      formula: '15% = 10% + (10% ÷ 2)',
      example: {
        q: '15% of 84',
        steps: ['10% of 84 = 8.4', '5% is half = 4.2', 'Add: 8.4 + 4.2 = 12.6']
      }
    },
    {
      id: 'mult5',
      tag: '×',
      title: 'Fast multiply by 5 & 25',
      summary: 'Replace ×5 with ÷2 × 10, and ×25 with ÷4 × 100. Division by small powers of two is dramatically faster.',
      formula: 'n × 5 = (n ÷ 2) × 10   |   n × 25 = (n ÷ 4) × 100',
      example: {
        q: '48 × 25',
        steps: ['48 ÷ 4 = 12', 'Multiply by 100', 'Answer → 1200']
      }
    },
    {
      id: 'near100',
      tag: '×',
      title: 'Near-100 multiplication',
      summary: 'Multiply numbers in the 90s in two seconds using how far each sits below 100.',
      formula: '(100−a)(100−b)  →  (100−a−b) | (a×b)',
      example: {
        q: '96 × 94',
        steps: ['Deficits: 4 and 6', 'Front: 96 − 6 = 90', 'Back: 4 × 6 = 24 → 9024']
      }
    },
    {
      id: 'round_sub',
      tag: '−',
      title: 'Round & add back subtraction',
      summary: 'Instead of borrowing across digits when subtracting 18, 29, or 47, subtract the friendly round number and add back the overshoot.',
      formula: 'a − 39 = (a − 40) + 1',
      example: {
        q: '142 − 38',
        steps: ['Subtract 40: 142 − 40 = 102', 'Overshot by 2, add it back', '102 + 2 = 104']
      }
    },
    {
      id: 'diff_sq',
      tag: '×',
      title: 'Difference of squares',
      summary: 'Whenever two numbers sit equally far from a clean midpoint (like 18 and 22, or 27 and 33), square the midpoint and subtract the gap squared.',
      formula: '(m − d)(m + d) = m² − d²',
      example: {
        q: '28 × 32',
        steps: ['Midpoint m = 30, gap d = 2', '30² − 2² = 900 − 4', 'Answer → 896']
      }
    },
    {
      id: 'sq_base',
      tag: 'x²',
      title: 'Square near a round base',
      summary: 'Use (a ± b)² around a round ten. Or remember the golden shortcut: n² = (n−d)(n+d) + d².',
      formula: 'n² = (n − d)(n + d) + d²',
      example: {
        q: '47²',
        steps: ['Distance to 50 is d = 3', '44 × 50 = 2200', 'Add 3² (9) → 2209']
      }
    }
  ];

  N.hints = {
    getHint,
    TRICKS_LIBRARY
  };
})(window.Numera);
