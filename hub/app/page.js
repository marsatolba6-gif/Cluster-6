import { Megaphone } from "lucide-react";
import announcements from "../data/announcements";
import { Card, SectionHero, date } from "../components/ui";
import { Shortcuts } from "../components/Navbar";
import Events from "../components/Events";
export default function Home() {
  return (
    <>
      <SectionHero>Leadership Hub</SectionHero>
      <Shortcuts />
      <div className="grid lg:grid-cols-2 gap-5 items-start">
        <Card>
          <h2>
            <Megaphone />
            Announcements
          </h2>
          {[...announcements]
            .sort((a, b) => b.date.localeCompare(a.date))
            .map((a) => (
              <section
                key={a.title}
                className="mt-5 pt-5 border-t border-white/15"
              >
                <div className="flex items-center gap-3 mb-2">
                  {a.important && (
                    <span className="text-xs font-semibold rounded-full px-3 py-1 bg-(--accent) text-black">
                      Important
                    </span>
                  )}
                  <small className="mt-0">{date(a.date)}</small>
                </div>
                <h3>{a.title}</h3>
                <p>{a.description}</p>
              </section>
            ))}
        </Card>
        <Events />
      </div>
    </>
  );
}
