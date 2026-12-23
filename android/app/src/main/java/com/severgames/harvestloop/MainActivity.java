package com.severgames.harvestloop;

import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;
import java.util.Locale;

/**
 * С Android 15 игра рисуется под системными панелями и сама отступает от них. env(safe-area-inset-*) в веб-вью до
 * версии 140 то приходит, то остаётся нулём, поэтому отступы отдаём сами: window.AndroidInsets.get() — «верх,право,
 * низ,лево» в CSS-пикселях, событие androidinsets — когда они изменились (читает src/ui/viewport.ts).
 */
public class MainActivity extends BridgeActivity {

    private volatile String insets = "0,0,0,0";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView == null) return;
        webView.addJavascriptInterface(new InsetsApi(), "AndroidInsets");
        float density = getResources().getDisplayMetrics().density;
        ViewCompat.setOnApplyWindowInsetsListener(webView, (v, windowInsets) -> {
            Insets i = windowInsets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            String now = String.format(Locale.US, "%.2f,%.2f,%.2f,%.2f", i.top / density, i.right / density, i.bottom / density, i.left / density);
            if (!now.equals(insets)) {
                insets = now;
                webView.evaluateJavascript("window.dispatchEvent(new Event('androidinsets'))", null);
            }
            return ViewCompat.onApplyWindowInsets(v, windowInsets);
        });
        ViewCompat.requestApplyInsets(webView);
    }

    private class InsetsApi {

        @JavascriptInterface
        public String get() {
            return insets;
        }
    }
}
