package app.cache.sharein

/**
 * Which shared addresses may be read: another app's content:// only. Never a file, a resource, or
 * anything served by Cache itself, which would hand its private files to whoever sent the share.
 */
internal fun acceptableShare(
  scheme: String?,
  authority: String?,
  packageName: String,
  ownAuthorities: Set<String>
): Boolean {
  if (scheme != "content") return false
  // "0@authority" names the same provider for another user
  val host = authority?.substringAfterLast('@') ?: return false
  return host.isNotEmpty() &&
    !host.equals(packageName, ignoreCase = true) &&
    !host.startsWith("$packageName.", ignoreCase = true) &&
    ownAuthorities.none { it.equals(host, ignoreCase = true) }
}
