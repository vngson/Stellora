package com.faedra.stellora

fun acceptPoint(distance: Float?, accuracy: Float, minimum: Int): Boolean = accuracy.isFinite() && accuracy in 0f..100f && (distance == null || distance >= minimum)
