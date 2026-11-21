import type { APIRoute } from 'astro';
import { buildIcs } from '../../lib/ics';
import { getUpcomingEvents } from '../../lib/weeks';

export function getStaticPaths() {
  return getUpcomingEvents().map((event) => ({
    params: { id: event.id },
    props: { event },
  }));
}

export const GET: APIRoute = ({ props }) => {
  const event = props.event as ReturnType<typeof getUpcomingEvents>[number];
  return new Response(buildIcs(event), {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `attachment; filename="${event.id}.ics"`,
    },
  });
};
