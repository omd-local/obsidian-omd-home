import Foundation

protocol CalendarDateWritable: AnyObject {
    var isAllDay: Bool { get set }
    var timeZone: TimeZone? { get set }
    var startDate: Date! { get set }
    var endDate: Date! { get set }
}

func applyEventDateRange(
    _ event: any CalendarDateWritable,
    dateRange: (start: Date, end: Date),
    allDay: Bool
) {
    if allDay {
        // A nil time zone means floating dates. dateRange was already parsed
        // in the system time zone; do not pin all-day events to that region.
        event.timeZone = nil
    }
    event.startDate = dateRange.start
    event.endDate = dateRange.end
    // Apply the requested mode after every date/time-zone mutation.
    event.isAllDay = allDay
}

func allDayExclusiveEnd(_ end: Date, timeZone: TimeZone) -> Date {
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = timeZone
    let startOfDay = calendar.startOfDay(for: end)
    // Apple TN3130: macOS 13+ returns the last included day's 23:59:59; older
    // EventKit returned the following midnight. OMD keeps an exclusive End.
    if end == startOfDay { return end }
    return calendar.dateInterval(of: .day, for: end)?.end ?? end
}

func dateOnlyString(_ value: Date, timeZone: TimeZone) -> String {
    var calendar = Calendar(identifier: .gregorian)
    calendar.locale = Locale(identifier: "en_US_POSIX")
    calendar.timeZone = timeZone
    let components = calendar.dateComponents([.year, .month, .day], from: value)
    return String(format: "%04d-%02d-%02d", components.year ?? 0, components.month ?? 0, components.day ?? 0)
}
