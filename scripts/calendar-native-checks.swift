import EventKit
import Foundation

// No EKEventStore, EKCalendar or EKEvent is constructed by this executable.
// These checks exercise the compiled production helpers, not a reimplementation.
@main
struct CalendarNativeChecks {
    static func main() throws {
        var passed: [String] = []
        func check(_ name: String, _ assertion: () throws -> Bool) throws {
            guard try assertion() else {
                throw NSError(domain: "CalendarNativeChecks", code: 1, userInfo: [NSLocalizedDescriptionKey: name])
            }
            passed.append(name)
        }
        func rejects(_ action: () throws -> Void) -> Bool {
            do { try action(); return false } catch { return true }
        }
        func record(start: String, end: String, allDay: Bool) throws -> EventRecord {
            let data = try JSONSerialization.data(withJSONObject: [
                "id": "vault:synthetic.md", "title": "OMD synthetic boundary", "start": start,
                "end": end, "allDay": allDay, "calendar": "fixture", "source": "vault",
            ])
            return try JSONDecoder().decode(EventRecord.self, from: data)
        }

        for (zoneName, start, end, hours) in [
            ("America/Los_Angeles", "2027-03-14", "2027-03-15", 23.0),
            ("America/Los_Angeles", "2027-11-07", "2027-11-08", 25.0),
            ("Pacific/Auckland", "2027-09-26", "2027-09-27", 23.0),
            ("Pacific/Auckland", "2027-04-04", "2027-04-05", 25.0),
        ] {
            guard let zone = TimeZone(identifier: zoneName) else {
                throw NSError(domain: "CalendarNativeChecks", code: 2, userInfo: [NSLocalizedDescriptionKey: "Missing time zone: \(zoneName)"])
            }
            let range = try eventDateRange(record(start: start, end: end, allDay: true), localTimeZone: zone)
            try check("all-day exclusive bounds: \(zoneName) \(start) (\(Int(hours))h)") {
                range.end.timeIntervalSince(range.start) == hours * 3_600
                    && dateOnlyString(range.start, timeZone: zone) == start
                    && dateOnlyString(range.end, timeZone: zone) == end
            }
        }

        let utc = TimeZone(secondsFromGMT: 0)!
        for (name, start, end) in [
            ("timed spring-forward", "2027-03-14T01:30:00-08:00", "2027-03-14T03:30:00-07:00"),
            ("timed repeated hour", "2027-11-07T01:30:00-07:00", "2027-11-07T01:30:00-08:00"),
        ] {
            let range = try eventDateRange(record(start: start, end: end, allDay: false), localTimeZone: utc)
            try check(name) {
                range.end.timeIntervalSince(range.start) == 3_600 && !sameInstant(range.start, range.end)
            }
        }
        try check("timed values require an explicit offset") {
            rejects { _ = try isoDateTime("2027-11-07T01:30:00") }
        }
        try check("invalid all-day date is rejected") {
            rejects { _ = try dateOnly("2026-02-30", timeZone: utc) }
        }
        try check("all-day End remains exclusive and after Start") {
            rejects {
                _ = try eventDateRange(record(start: "2027-04-04", end: "2027-04-04", allDay: true), localTimeZone: utc)
            }
        }
        try check("reversed timed range is rejected") {
            rejects {
                _ = try eventDateRange(record(start: "2027-04-04T02:00:00Z", end: "2027-04-04T01:00:00Z", allDay: false), localTimeZone: utc)
            }
        }
        try check("recurrence spans use native EventKit enum values") {
            spanValue("this") == .thisEvent && spanValue("future") == .futureEvents
        }
        let markerId = "fixture-中文 /?#%"
        let marker = try clientRequestMarker(markerId)
        try check("create recovery marker round-trips Unicode and reserved characters") {
            clientRequestId(from: marker) == markerId
                && marker.absoluteString.contains("%2F")
        }
        try check("ambiguous or malformed create markers are rejected") {
            clientRequestId(from: URL(string: "omd-home://calendar-event/fixture?extra=1")) == nil
                && clientRequestId(from: URL(string: "omd-home://calendar-event/a/b")) == nil
                && rejects { _ = try clientRequestMarker(" fixture") }
                && rejects { _ = try clientRequestMarker("fixture\n") }
        }
        let around = try isoDateTime("2027-11-07T01:30:00-07:00")
        let window = boundedSearchWindow(around: around)
        try check("recovery lookup window remains bounded across DST") {
            around.timeIntervalSince(window.start) == 86_400
                && window.end.timeIntervalSince(around) == 86_400
        }

        let report: [String: Any] = [
            "scope": "compiled production pure helpers with native Foundation and EventKit enums",
            "calendar_store_accessed": false,
            "calendar_permission_requested": false,
            "persisted_calendar_acceptance": "NOT RUN",
            "passed": passed.count,
            "checks": passed,
        ]
        let output = try JSONSerialization.data(withJSONObject: report, options: [.prettyPrinted, .sortedKeys])
        FileHandle.standardOutput.write(output)
        FileHandle.standardOutput.write(Data("\n".utf8))
    }
}
