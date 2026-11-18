const express = require('express');
const { createEvent, deleteEvent, findEventById, listEvents, updateEvent } = require('../data/calendar-events');
const { HttpError } = require('../http/errors');
const { readBoolean, readDateTime, readFields, readId, readOptionalText, readText } = require('../http/input');
const { requireMember, isGm, requireGm } = require('./membership');
const { logActivity } = require('./activity');

const EVENT_FIELDS = new Map([
  ['title', (value) => readText(value, 'Title', 120)],
  ['description', (value) => readOptionalText(value, 'Description', 2000)],
  ['startsAt', (value) => readDateTime(value, 'Start')],
  ['endsAt', (value) => readDateTime(value, 'End')],
  ['isGmOnly', (value) => readBoolean(value, 'isGmOnly')],
]);

const router = express.Router({ mergeParams: true });

function checkTimes(startsAt, endsAt) {
  if (new Date(endsAt) <= new Date(startsAt)) {
    throw new HttpError(400, 'The event has to end after it starts');
  }
}

async function findEventInCampaign(req) {
  const id = readId(req.params.eventId);
  const event = id === undefined ? undefined : await findEventById(id);
  if (!event || event.campaignId !== req.membership.campaign.id || (event.isGmOnly && !isGm(req))) {
    throw new HttpError(404, 'Event not found');
  }
  return event;
}

router.get('/', requireMember, async (req, res) => {
  const from = req.query.from === undefined ? undefined : readDateTime(req.query.from, 'from');
  res.json(await listEvents(req.membership.campaign.id, { includeGmOnly: isGm(req), from }));
});

router.post('/', requireMember, async (req, res) => {
  requireGm(req, 'schedule events');
  const fields = readFields(req.body ?? {}, EVENT_FIELDS, 'event');
  for (const [key, label] of [['title', 'Title'], ['startsAt', 'Start'], ['endsAt', 'End']]) {
    if (fields[key] === undefined) {
      throw new HttpError(400, `${label} is required`);
    }
  }
  checkTimes(fields.startsAt, fields.endsAt);
  const event = await createEvent({ campaignId: req.membership.campaign.id, ...fields });
  await logActivity(req, 'event', `Scheduled: ${event.title}`, { gmOnly: event.isGmOnly });
  res.status(201).json(event);
});

router.get('/:eventId', requireMember, async (req, res) => {
  res.json(await findEventInCampaign(req));
});

router.patch('/:eventId', requireMember, async (req, res) => {
  requireGm(req, 'edit events');
  const event = await findEventInCampaign(req);
  const changes = readFields(req.body ?? {}, EVENT_FIELDS, 'event');
  if (Object.keys(changes).length === 0) {
    throw new HttpError(400, 'Send at least one field to change');
  }
  checkTimes(changes.startsAt ?? event.startsAt, changes.endsAt ?? event.endsAt);
  res.json(await updateEvent(event.id, changes));
});

router.delete('/:eventId', requireMember, async (req, res) => {
  requireGm(req, 'delete events');
  const event = await findEventInCampaign(req);
  await deleteEvent(event.id);
  res.status(204).end();
});

module.exports = router;
