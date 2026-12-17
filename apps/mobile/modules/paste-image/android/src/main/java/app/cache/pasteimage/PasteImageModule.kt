package app.cache.pasteimage

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class PasteImageModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("PasteImage")

    View(PasteImageView::class) {
      Events("onImage", "onImageError")
    }
  }
}
