import { useAuthStore } from "../store/authStore.js";
import { PageShell } from "../components/PageShell.jsx";
import { CalendarView } from "../components/calendar/CalendarView.jsx";

export default function Calendar() {
  const user = useAuthStore((state) => state.user);

  return (
    <PageShell active="Calendar" title="Calendar">
      <CalendarView user={user} view="week" />
    </PageShell>
  );
}
