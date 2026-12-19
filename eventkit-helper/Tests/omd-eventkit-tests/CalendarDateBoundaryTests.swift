import Foundation
import XCTest
@testable import omd_eventkit

final class CalendarDateBoundaryTests: XCTestCase {
    func testModernAndLegacySingleDayEndsUseTheSameExclusiveDate() throws {
        for zone in ["UTC", "Pacific/Auckland", "America/Los_Angeles"] {
            let timeZone = try XCTUnwrap(TimeZone(identifier: zone))
            let exclusive = try dateOnly("2026-12-20", timeZone: timeZone)
            let modern = exclusive.addingTimeInterval(-1)
            XCTAssertEqual(dateOnlyString(allDayExclusiveEnd(modern, timeZone: timeZone), timeZone: timeZone), "2026-12-20", zone)
            XCTAssertEqual(allDayExclusiveEnd(modern, timeZone: timeZone), exclusive, zone)
            XCTAssertEqual(allDayExclusiveEnd(exclusive, timeZone: timeZone), exclusive, zone)
        }
    }

    func testMultiDayEndOnlyAdvancesPastTheLastIncludedDate() throws {
        let timeZone = try XCTUnwrap(TimeZone(identifier: "Pacific/Auckland"))
        let modern = try isoDateTime("2026-12-21T23:59:59+13:00")
        XCTAssertEqual(dateOnlyString(allDayExclusiveEnd(modern, timeZone: timeZone), timeZone: timeZone), "2026-12-22")
    }

    func testExclusiveEndUsesCalendarDaysAcrossDaylightSavingChanges() throws {
        for (zone, startDate, endDate, hours) in [
            ("America/Los_Angeles", "2026-03-08", "2026-03-09", 23),
            ("America/Los_Angeles", "2026-11-01", "2026-11-02", 25),
            ("Pacific/Auckland", "2026-04-05", "2026-04-06", 25),
            ("Pacific/Auckland", "2026-09-27", "2026-09-28", 23),
        ] {
            let timeZone = try XCTUnwrap(TimeZone(identifier: zone))
            let start = try dateOnly(startDate, timeZone: timeZone)
            let exclusive = try dateOnly(endDate, timeZone: timeZone)
            let modern = exclusive.addingTimeInterval(-1)
            XCTAssertEqual(exclusive.timeIntervalSince(start), Double(hours * 60 * 60), zone)
            XCTAssertEqual(allDayExclusiveEnd(modern, timeZone: timeZone), exclusive, zone)
            XCTAssertEqual(dateOnlyString(allDayExclusiveEnd(modern, timeZone: timeZone), timeZone: timeZone), endDate, zone)
        }
    }

    func testAllDayWriteFinishesWithFloatingDatesAndTheRequestedFlag() throws {
        let timeZone = try XCTUnwrap(TimeZone(identifier: "Pacific/Auckland"))
        let start = try dateOnly("2026-12-19", timeZone: timeZone)
        let end = try dateOnly("2026-12-20", timeZone: timeZone)
        let event = ResettingDateTarget()
        applyEventDateRange(event, dateRange: (start, end), allDay: true)
        XCTAssertTrue(event.isAllDay)
        XCTAssertNil(event.timeZone)
        XCTAssertEqual(event.startDate, start)
        XCTAssertEqual(event.endDate, end)
        XCTAssertEqual(event.changes.last, "allDay")
    }

    func testTimedWriteKeepsTheExistingTimeZoneAndExactInstants() throws {
        let timeZone = try XCTUnwrap(TimeZone(identifier: "Pacific/Auckland"))
        let start = try isoDateTime("2026-12-19T09:30:00+13:00")
        let end = try isoDateTime("2026-12-19T10:45:00+13:00")
        let event = ResettingDateTarget()
        event.timeZone = timeZone
        event.isAllDay = true
        event.changes.removeAll()
        applyEventDateRange(event, dateRange: (start, end), allDay: false)
        XCTAssertFalse(event.isAllDay)
        XCTAssertEqual(event.timeZone, timeZone)
        XCTAssertEqual(event.startDate, start)
        XCTAssertEqual(event.endDate, end)
        XCTAssertFalse(event.changes.contains("timeZone"))
    }

    func testCreateRecoveryMatchesModernAllDayEndWithoutAcceptingChangedPayload() throws {
        let timeZone = Calendar.current.timeZone
        let exclusive = try dateOnly("2026-12-20", timeZone: timeZone)
        let modern = exclusive.addingTimeInterval(-1)
        XCTAssertTrue(sameInstant(allDayExclusiveEnd(modern, timeZone: timeZone), exclusive))
        XCTAssertFalse(sameInstant(allDayExclusiveEnd(modern, timeZone: timeZone), try dateOnly("2026-12-21", timeZone: timeZone)))
    }
}

// Make setter ordering observable without opening an EventKit store. These
// synthetic resets do not assert undocumented behavior of Apple's setters.
private final class ResettingDateTarget: CalendarDateWritable {
    var changes: [String] = []
    var isAllDay = false { didSet { changes.append("allDay") } }
    var timeZone: TimeZone? { didSet { isAllDay = false; changes.append("timeZone") } }
    var startDate: Date! { didSet { isAllDay = false; changes.append("start") } }
    var endDate: Date! { didSet { isAllDay = false; changes.append("end") } }
}
