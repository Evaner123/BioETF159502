package com.bioetf.monitor

import android.app.Activity
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.graphics.Typeface
import android.view.Gravity
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

class MainActivity : Activity() {
    private val executor = Executors.newSingleThreadExecutor()
    private val handler = Handler(Looper.getMainLooper())
    private lateinit var status: TextView
    private lateinit var headline: TextView
    private lateinit var detail: TextView
    private lateinit var list: TextView

    private val refresh = object : Runnable {
        override fun run() {
            loadLatest()
            handler.postDelayed(this, 60_000L)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(36, 42, 36, 24)
            setBackgroundColor(0xFFF7F8FA.toInt())
        }
        val title = text("BioETF 159502", 24f, true)
        status = text("正在连接后台…", 13f, false)
        headline = text("--", 40f, true)
        detail = text("等待服务器数据", 14f, false)
        list = text("", 13f, false)
        root.addView(title)
        root.addView(status)
        root.addView(headline)
        root.addView(detail)
        val scroll = ScrollView(this)
        scroll.addView(list)
        root.addView(scroll, LinearLayout.LayoutParams(-1, 0, 1f))
        setContentView(root)
    }

    private fun text(value: String, size: Float, bold: Boolean) = TextView(this).apply {
        text = value
        textSize = size
        setTextColor(0xFF17202A.toInt())
        if (bold) setTypeface(null, Typeface.BOLD)
        setPadding(0, 12, 0, 12)
    }

    private fun loadLatest() {
        executor.execute {
            try {
                val base = BuildConfig.API_BASE_URL.trimEnd('/')
                require(!base.contains("YOUR-WORKER")) { "请先配置后台 API 地址" }
                val conn = (URL("$base/api/latest").openConnection() as HttpURLConnection).apply {
                    connectTimeout = 12000
                    readTimeout = 12000
                    requestMethod = "GET"
                }
                val body = conn.inputStream.bufferedReader().use { it.readText() }
                conn.disconnect()
                val json = JSONObject(body)
                runOnUiThread {
                    val state = json.optString("status", "unknown")
                    status.text = "后台状态：$state"
                    val ret = if (json.isNull("returnPct")) null else json.optDouble("returnPct")
                    headline.text = ret?.let { String.format("%+.2f%%", it) } ?: "--"
                    detail.text = "覆盖权重：${String.format("%.1f", json.optDouble("coveragePct"))}%  |  汇率：${json.optString("fx", "--")}\n行情时间：${json.optString("updatedAt", "--")}\n数据源：${json.optString("provider", "--")}\n${json.optString("message", "")}"
                    val rows = json.optJSONArray("stocks")
                    val sb = StringBuilder("股票明细（按权重贡献排序）\n\n")
                    if (rows != null) {
                        for (i in 0 until rows.length()) {
                            val s = rows.getJSONObject(i)
                            sb.append(String.format("%-8s  %8s  权重 %5.2f%%  贡献 %+.4f%%\n",
                                s.optString("symbol"), s.optString("changePct"),
                                s.optDouble("weightPct"), s.optDouble("contributionPct")))
                        }
                    }
                    list.text = sb.toString()
                }
            } catch (e: Exception) {
                runOnUiThread {
                    status.text = "连接失败"
                    headline.text = "--"
                    detail.text = e.message ?: "请检查后台地址及网络"
                    list.text = "没有有效行情时不会用0涨跌幅填充。"
                }
            }
        }
    }

    override fun onResume() {
        super.onResume()
        handler.removeCallbacks(refresh)
        handler.post(refresh)
    }

    override fun onPause() {
        handler.removeCallbacks(refresh)
        super.onPause()
    }

    override fun onDestroy() {
        executor.shutdownNow()
        super.onDestroy()
    }
}
