import Foundation
import XCTest
@testable import omd_eventkit

final class CalendarBoundaryAndMutationTests: XCTestCase {
    func testModernAndLegacyAllDayEndsHaveTheSameExclusiveDate() throws {
        for zone in ["UTC", "Pacific/Auckland", "America/Los_Angeles"] {
            let timeZone = try XCTUnwrap(TimeZone(identifier: zone))
            let exclusive = try dateOnly("2026-12-20", timeZone: timeZone)
            let modern = eventKitEndDate(exclusive, allDay: true)
            XCTAssertEqual(modern, exclusive.addingTimeInterval(-1), zone)
            XCTAssertEqual(exclusiveEndDate(modern, allDay: true, localTimeZone: timeZone), exclusive, zone)
            XCTAssertEqual(exclusiveEndDate(exclusive, allDay: true, localTimeZone: timeZone), exclusive, zone)
            XCTAssertEqual(dateOnlyString(modern, timeZone: timeZone), "2026-12-19", zone)
        }
    }

    func testMultiDayEndDoesNotAddAnExtraIncludedDay() throws {
        let timeZone = try XCTUnwrap(TimeZone(identifier: "Pacific/Auckland"))
        let exclusive = try dateOnly("2026-12-22", timeZone: timeZone)
        let modern = try isoDateTime("2026-12-21T23:59:59+13:00")
        XCTAssertEqual(eventKitEndDate(exclusive, allDay: true), modern)
        XCTAssertEqual(dateOnlyString(exclusiveEndDate(modern, allDay: true, localTimeZone: timeZone), timeZone: timeZone), "2026-12-22")
    }

    func testAllDayRoundTripsUseLocalDaysAcrossBothDSTTransitions() throws {
        for (zone, startDate, endDate, hours) in [
            ("America/Los_Angeles", "2026-03-08", "2026-03-09", 23),
            ("America/Los_Angeles", "2026-11-01", "2026-11-02", 25),
            ("Pacific/Auckland", "2026-04-05", "2026-04-06", 25),
            ("Pacific/Auckland", "2026-09-27", "2026-09-28", 23),
        ] {
            let timeZone = try XCTUnwrap(TimeZone(identifier: zone))
            let range = try eventDateRange(syntheticEventRecord(start: startDate, end: endDate, allDay: true), localTimeZone: timeZone)
            XCTAssertEqual(range.end.timeIntervalSince(range.start), Double(hours * 60 * 60), zone)
            let returned = exclusiveEndDate(eventKitEndDate(range.end, allDay: true), allDay: true, localTimeZone: timeZone)
            XCTAssertEqual(returned, range.end, zone)
            XCTAssertEqual(dateOnlyString(returned, timeZone: timeZone), endDate, zone)
        }
    }

    func testTimedBoundariesKeepExactInstantsAcrossZones() throws {
        let start = "2026-12-19T09:30:00+13:00"
        let end = "2026-12-19T10:45:00+13:00"
        for zone in ["UTC", "Pacific/Auckland", "America/Los_Angeles"] {
            let timeZone = try XCTUnwrap(TimeZone(identifier: zone))
            let range = try eventDateRange(syntheticEventRecord(start: start, end: end, allDay: false), localTimeZone: timeZone)
            XCTAssertEqual(range.start, try isoDateTime(start))
            XCTAssertEqual(eventKitEndDate(range.end, allDay: false), try isoDateTime(end))
            XCTAssertEqual(exclusiveEndDate(range.end, allDay: false, localTimeZone: timeZone), try isoDateTime(end))
        }
    }

    func testInvalidAllDayDatesAndNonpositiveRangesAreRejected() throws {
        let timeZone = try XCTUnwrap(TimeZone(identifier: "Pacific/Auckland"))
        for invalid in ["2026-02-29", "2026-13-01", "2026-12-32", "2026-2-01", "2026-12-19T00:00:00Z"] {
            XCTAssertThrowsError(try dateOnly(invalid, timeZone: timeZone), invalid)
        }
        XCTAssertThrowsError(try eventDateRange(syntheticEventRecord(start: "2026-12-20", end: "2026-12-20", allDay: true), localTimeZone: timeZone))
        XCTAssertThrowsError(try eventDateRange(syntheticEventRecord(start: "2026-12-21", end: "2026-12-20", allDay: true), localTimeZone: timeZone))
        XCTAssertThrowsError(try eventDateRange(syntheticEventRecord(start: "2026-12-19T09:30:00", end: "2026-12-19T10:45:00", allDay: false), localTimeZone: timeZone))
    }

    func testFreshWritableMatchingVersionAllowsMutationValidation() throws {
        let version = "2026-12-19T01:02:03.000Z"
        XCTAssertNoThrow(try requireWritableUnchangedEvent(version, allowsContentModifications: true, actualModifiedAt: isoDateTime(version)))
        XCTAssertNoThrow(try requireWritableUnchangedEvent("2026-12-19T14:02:03+13:00", allowsContentModifications: true, actualModifiedAt: isoDateTime(version)))
    }

    func testReadOnlyOrMissingCalendarRejectsEvenAMatchingVersion() throws {
        let version = "2026-12-19T01:02:03.000Z"
        let actual = try isoDateTime(version)
        for writable in [false, nil] as [Bool?] {
            assertCalendarNotWritable {
                try requireWritableUnchangedEvent(version, allowsContentModifications: writable, actualModifiedAt: actual)
            }
            // Missing/stale version information must never bypass a denied calendar.
            assertCalendarNotWritable {
                try requireWritableUnchangedEvent(nil, allowsContentModifications: writable, actualModifiedAt: nil)
            }
        }
    }

    func testWritableCalendarStillRejectsMissingAndStaleVersions() throws {
        let version = "2026-12-19T01:02:03.000Z"
        let actual = try isoDateTime(version)
        for (expected, modified) in [(nil, actual), (version, nil), ("2026-12-19T01:02:02.000Z", actual)] as [(String?, Date?)] {
            XCTAssertThrowsError(try requireWritableUnchangedEvent(expected, allowsContentModifications: true, actualModifiedAt: modified)) { error in
                guard case HelperError.eventChanged = error else { return XCTFail("Expected version conflict") }
            }
        }
        XCTAssertThrowsError(try requireWritableUnchangedEvent("not-a-timestamp", allowsContentModifications: true, actualModifiedAt: actual))
    }
}

private func syntheticEventRecord(start: String, end: String, allDay: Bool) -> EventRecord {
    EventRecord(id: "synthetic", title: "Synthetic boundary", start: start, end: end, allDay: allDay, calendar: "Synthetic", source: "external")
}

private func assertCalendarNotWritable(_ operation: () throws -> Void, file: StaticString = #filePath, line: UInt = #line) {
    XCTAssertThrowsError(try operation(), file: file, line: line) { error in
        guard case HelperError.calendarNotFound = error else { return XCTFail("Expected unavailable/read-only calendar", file: file, line: line) }
    }
}
