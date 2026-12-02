const express = require('express');
const { createEvent, deleteEvent, findEventById, listEvents, updateEvent } = require('../data/calendar-events');
const { HttpError } = require('../http/errors');
const { readDateTime, readId } = require('../http/input');
const { EVENT, checkEventTimes, readChanges, readNew } = require('../fields');
const { requireMember, isGm, requireGm } = require('./membership');
const { logActivity } = require('./activity');

const router = express.Router({ mergeParams: true });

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
  const fields = readNew(req.body, EVENT);
  checkEventTimes(fields.startsAt, fields.endsAt);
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
  const changes = readChanges(req.body, EVENT);
  if (Object.keys(changes).length === 0) {
    throw new HttpError(400, 'Send at least one field to change');
  }
  checkEventTimes(changes.startsAt ?? event.startsAt, changes.endsAt ?? event.endsAt);
  res.json(await updateEvent(event.id, changes));
});

router.delete('/:eventId', requireMember, async (req, res) => {
  requireGm(req, 'delete events');
  const event = await findEventInCampaign(req);
  await deleteEvent(event.id);
  res.status(204).end();
});

module.exports = router;
