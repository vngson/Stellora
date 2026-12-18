package com.faedra.stellora
import org.junit.Assert.*
import org.junit.Test
class TrackingRulesTest {
 @Test fun firstPointAndMinimumDistance() { assertTrue(acceptPoint(null, 15f, 10)); assertFalse(acceptPoint(9f, 15f, 10)); assertTrue(acceptPoint(10f, 15f, 10)) }
 @Test fun rejectsPoorAccuracy() { assertFalse(acceptPoint(null, 101f, 10)); assertFalse(acceptPoint(100f, Float.NaN, 10)); assertFalse(acceptPoint(100f, -1f, 10)) }
}
