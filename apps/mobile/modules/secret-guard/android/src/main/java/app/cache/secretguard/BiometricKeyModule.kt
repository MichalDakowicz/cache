package app.cache.secretguard

import android.content.Context
import androidx.biometric.BiometricManager.Authenticators.BIOMETRIC_STRONG
import androidx.biometric.BiometricPrompt
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.security.GeneralSecurityException
import java.security.ProviderException
import javax.crypto.Cipher

class BiometricKeyModule : Module() {
  private val context: Context
    get() = appContext.reactContext?.applicationContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("BiometricKey")

    Function("has") { BiometricVault.opening(context) != null }

    AsyncFunction("save") { bytes: ByteArray ->
      try {
        BiometricVault.seal(context, bytes)
        true
      } catch (e: Exception) {
        // no strong biometric enrolled, or a Keystore that refuses
        BiometricVault.clear(context)
        false
      } finally {
        bytes.fill(0)
      }
    }

    Function("clear") { BiometricVault.clear(context) }

    AsyncFunction("load") { title: String, cancel: String, promise: Promise ->
      val activity = appContext.currentActivity as? FragmentActivity
      val cipher = BiometricVault.opening(context)
      val sealed = BiometricVault.sealed(context)
      if (activity == null || cipher == null || sealed == null) promise.resolve(null)
      else prompt(activity, cipher, sealed, title, cancel, promise)
    }.runOnQueue(Queues.MAIN)
  }

  private fun prompt(
    activity: FragmentActivity,
    cipher: Cipher,
    sealed: ByteArray,
    title: String,
    cancel: String,
    promise: Promise,
  ) {
    val answer = object : BiometricPrompt.AuthenticationCallback() {
      override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
        val bytes = try {
          result.cryptoObject?.cipher?.doFinal(sealed)
        } catch (e: GeneralSecurityException) {
          null
        } catch (e: ProviderException) {
          null
        }
        promise.resolve(bytes)
      }

      // cancelled, locked out or failed for good; a finger that did not match keeps the prompt open
      override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
        promise.resolve(null)
      }
    }
    val info = BiometricPrompt.PromptInfo.Builder()
      .setTitle(title)
      .setNegativeButtonText(cancel)
      .setAllowedAuthenticators(BIOMETRIC_STRONG)
      .setConfirmationRequired(false)
      .build()
    BiometricPrompt(activity, ContextCompat.getMainExecutor(activity), answer)
      .authenticate(info, BiometricPrompt.CryptoObject(cipher))
  }
}
