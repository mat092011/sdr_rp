/**
 * Generates a cryptographically secure random number between 0 (inclusive) and 1 (exclusive).
 * This is a secure replacement for Math.random().
 */
export function secureRandom() {
    const array = new Uint32Array(1);
    crypto.getRandomValues(array);
    // Convert the 32-bit unsigned integer to a float in [0, 1)
    // We divide by 2^32 (4294967296) to get a value in [0, 1)
    return array[0] / 4294967296;
}
