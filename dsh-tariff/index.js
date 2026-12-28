// Host half of dsh-tariff. The widget is fully client-side: the schedule is
// computed from UTC in the browser and the two preferences live in
// localStorage. The host therefore exposes only the empty plugin entry point
// required by the bundle patch; it registers no routes, timers or listeners.
export function apply() {}
