const express = require('express');
const { parseNotation, formatNotation, rollDice } = require('../dice');
const { readText } = require('../http/input');

const router = express.Router();

router.post('/roll', (req, res) => {
  const notation = parseNotation(readText(req.body?.expression, 'Dice notation'));
  const { results, total } = rollDice(notation);
  res.json({ expression: formatNotation(notation), results, modifier: notation.modifier, total });
});

module.exports = router;
