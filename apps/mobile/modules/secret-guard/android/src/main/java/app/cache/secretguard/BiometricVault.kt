package app.cache.secretguard

import android.content.Context
import android.os.Build
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyPermanentlyInvalidatedException
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.GeneralSecurityException
import java.security.KeyFactory
import java.security.KeyPairGenerator
import java.security.KeyStore
import java.security.PrivateKey
import java.security.ProviderException
import java.security.spec.MGF1ParameterSpec
import java.security.spec.X509EncodedKeySpec
import javax.crypto.Cipher
import javax.crypto.spec.OAEPParameterSpec
import javax.crypto.spec.PSource

private const val KEYSTORE = "AndroidKeyStore"
private const val ALIAS = "cache-secrets-key"
private const val PREFS = "cache-secret-guard"
private const val BLOB = "blob"
private const val TRANSFORM = "RSA/ECB/OAEPWithSHA-256AndMGF1Padding"

/**
 * An RSA pair in the Keystore: the public half seals without asking, the private half needs a
 * strong biometric for every use, and a newly enrolled one destroys it.
 */
internal object BiometricVault {
  private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  private fun keys() = KeyStore.getInstance(KEYSTORE).apply { load(null) }

  // the Keystore only does MGF1 with SHA-1
  private fun padding() =
    OAEPParameterSpec("SHA-256", "MGF1", MGF1ParameterSpec.SHA1, PSource.PSpecified.DEFAULT)

  fun sealed(context: Context): ByteArray? =
    prefs(context).getString(BLOB, null)?.let { Base64.decode(it, Base64.NO_WRAP) }

  /** A cipher waiting for the prompt, or null when nothing usable is kept. */
  fun opening(context: Context): Cipher? {
    if (sealed(context) == null) return null
    return try {
      val key = keys().getKey(ALIAS, null) as? PrivateKey ?: return null.also { clear(context) }
      Cipher.getInstance(TRANSFORM).apply { init(Cipher.DECRYPT_MODE, key, padding()) }
    } catch (e: KeyPermanentlyInvalidatedException) {
      clear(context)
      null
    } catch (e: GeneralSecurityException) {
      null
    } catch (e: ProviderException) {
      // the Keystore itself failing says nothing about the kept key: the blob stays
      null
    }
  }

  /** A fresh pair each time, so a destroyed one never stays behind. Throws when none can be made. */
  fun seal(context: Context, bytes: ByteArray) {
    clear(context)
    val purposes = KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
    val spec = KeyGenParameterSpec.Builder(ALIAS, purposes)
      .setKeySize(2048)
      .setDigests(KeyProperties.DIGEST_SHA256, KeyProperties.DIGEST_SHA1)
      .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_RSA_OAEP)
      .setUserAuthenticationRequired(true)
      .setInvalidatedByBiometricEnrollment(true)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      spec.setUserAuthenticationParameters(0, KeyProperties.AUTH_BIOMETRIC_STRONG)
    }
    val pair = KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_RSA, KEYSTORE)
      .apply { initialize(spec.build()) }
      .generateKeyPair()
    // a copy of the public key, outside the Keystore: some versions ask for auth on the original
    val open = KeyFactory.getInstance(KeyProperties.KEY_ALGORITHM_RSA)
      .generatePublic(X509EncodedKeySpec(pair.public.encoded))
    val cipher = Cipher.getInstance(TRANSFORM).apply { init(Cipher.ENCRYPT_MODE, open, padding()) }
    val blob = Base64.encodeToString(cipher.doFinal(bytes), Base64.NO_WRAP)
    check(prefs(context).edit().putString(BLOB, blob).commit()) { "not stored" }
  }

  fun clear(context: Context) {
    prefs(context).edit().clear().commit()
    try {
      keys().deleteEntry(ALIAS)
    } catch (e: GeneralSecurityException) {
      // without the sealed bytes the key opens nothing
    } catch (e: ProviderException) {
      // same
    }
  }
}
