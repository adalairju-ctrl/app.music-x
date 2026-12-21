package com.adalairju.searchemusicx

import android.Manifest
import android.content.Intent
import android.app.DownloadManager
import android.content.Context
import android.os.Environment
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.media.MediaPlayer
import android.net.Uri
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Divider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.lifecycleScope
import coil3.compose.AsyncImage
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.coroutines.coroutineContext

private val Amoled = Color(0xFF050507)
private val Card = Color(0xFF101013)
private val Line = Color(0xFF202024)
private val Muted = Color(0xFFA0A0A8)
private val Green = Color(0xFF24D366)

class MainActivity : ComponentActivity() {
    private val uiState = mutableStateOf(AppState())
    private var recordingJob: Job? = null

    private val micPermission = registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) startListening() else setMessage("Microphone permission is required to identify nearby music.", "error")
    }

    private val audioPicker = registerForActivityResult(ActivityResultContracts.GetContent()) { uri: Uri? ->
        if (uri != null) {
            lifecycleScope.launch {
                try {
                    val bytes = withContext(Dispatchers.IO) { contentResolver.openInputStream(uri)?.use { it.readBytes() } }
                    if (bytes == null || bytes.isEmpty()) setMessage("Could not read that audio file.", "error")
                    else identify(bytes, contentResolver.getType(uri) ?: "audio/mpeg")
                } catch (e: Exception) {
                    setMessage(e.message ?: "Could not open audio file.", "error")
                }
            }
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        uiState.value = loadState()
        window.statusBarColor = android.graphics.Color.rgb(5, 5, 5)
        window.navigationBarColor = android.graphics.Color.rgb(5, 5, 5)
        setContent {
            MaterialTheme(colorScheme = darkColorScheme(
                primary = Green,
                onPrimary = Amoled,
                background = Amoled,
                surface = Card,
                onSurface = Color.White,
                secondary = Muted,
                outline = Line,
            )) {
                SearcheMusicApp(
                    state = uiState.value,
                    onTab = { tab -> update { it.copy(tab = tab) } },
                    onListen = { if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == android.content.pm.PackageManager.PERMISSION_GRANTED) startListening() else micPermission.launch(Manifest.permission.RECORD_AUDIO) },
                    onCancel = { recordingJob?.cancel(); setMessage("Listening cancelled.", "idle") },
                    onUpload = { audioPicker.launch("audio/*") },
                    onSearch = ::search,
                    onSelectTrack = { track -> update { it.copy(selected = track, tab = "home") } },
                    onBack = { update { it.copy(selected = null) } },
                    onDelete = { id -> saveHistory(uiState.value.history.filterNot { it.id == id }); update { it.copy(history = it.history.filterNot { track -> track.id == id }) } },
                    onClearHistory = { saveHistory(emptyList()); update { it.copy(history = emptyList(), confirmClear = false) } },
                    onDuration = { seconds -> update { it.copy(duration = seconds) }; persistSettings(duration = seconds) },
                    onSetting = ::changeSetting,
                )
            }
        }
    }

    private fun update(transform: (AppState) -> AppState) {
        uiState.value = transform(uiState.value)
    }

    private fun setMessage(message: String, phase: String) {
        update { it.copy(phase = phase, message = message, progress = 0f, elapsed = 0) }
    }

    private fun startListening() {
        if (recordingJob?.isActive == true) return
        recordingJob = lifecycleScope.launch {
            update { it.copy(selected = null, phase = "listening", message = "Keep your phone close to the music source.", progress = 0f, elapsed = 0) }
            try {
                val seconds = uiState.value.duration
                val wav = recordWav(seconds) { progress, elapsed ->
                    update { it.copy(progress = progress, elapsed = elapsed) }
                }
                identify(wav, "audio/wav")
            } catch (e: kotlinx.coroutines.CancellationException) {
                setMessage("Listening cancelled.", "idle")
                throw e
            } catch (e: Exception) {
                setMessage(e.message ?: "Unable to record audio.", "error")
            }
        }
    }

    private suspend fun recordWav(seconds: Int, progress: (Float, Int) -> Unit): ByteArray = withContext(Dispatchers.IO) {
        val sampleRate = 16_000
        val minBuffer = AudioRecord.getMinBufferSize(sampleRate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
        if (minBuffer <= 0) error("Microphone is unavailable on this device.")
        val recorder = AudioRecord(MediaRecorder.AudioSource.MIC, sampleRate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, maxOf(minBuffer, 4096))
        if (recorder.state != AudioRecord.STATE_INITIALIZED) {
            recorder.release()
            error("Could not start the microphone.")
        }
        val pcm = ByteArrayOutputStream()
        val samples = ShortArray(2048)
        val started = System.currentTimeMillis()
        try {
            recorder.startRecording()
            while (true) {
                coroutineContext.ensureActive()
                val count = recorder.read(samples, 0, samples.size)
                if (count > 0) {
                    for (i in 0 until count) {
                        val value = samples[i].toInt()
                        pcm.write(value and 0xff)
                        pcm.write((value shr 8) and 0xff)
                    }
                }
                val elapsedMs = System.currentTimeMillis() - started
                val elapsedSec = (elapsedMs / 1000).toInt().coerceAtMost(seconds)
                withContext(Dispatchers.Main) { progress((elapsedMs.toFloat() / (seconds * 1000f)).coerceIn(0f, 1f), elapsedSec) }
                if (elapsedMs >= seconds * 1000L) break
            }
        } finally {
            if (recorder.recordingState == AudioRecord.RECORDSTATE_RECORDING) recorder.stop()
            recorder.release()
        }
        makeWav(pcm.toByteArray(), sampleRate)
    }

    private fun makeWav(pcm: ByteArray, sampleRate: Int): ByteArray {
        val out = ByteArrayOutputStream()
        fun text(value: String) = out.write(value.toByteArray(Charsets.US_ASCII))
        fun little(value: Int, bytes: Int) { repeat(bytes) { out.write((value shr (8 * it)) and 0xff) } }
        text("RIFF"); little(36 + pcm.size, 4); text("WAVE")
        text("fmt "); little(16, 4); little(1, 2); little(1, 2); little(sampleRate, 4)
        little(sampleRate * 2, 4); little(2, 2); little(16, 2)
        text("data"); little(pcm.size, 4); out.write(pcm)
        return out.toByteArray()
    }

    private suspend fun identify(audio: ByteArray, mime: String) {
        update { it.copy(phase = "analyzing", message = "Analyzing audio sample...", progress = 0f, elapsed = 0) }
        try {
            val response = request("/api/identify", JSONObject().put("audioBase64", android.util.Base64.encodeToString(audio, android.util.Base64.NO_WRAP)).put("mimeType", mime))
            if (!response.optBoolean("identified")) {
                setMessage(response.optString("reason", "No clear music match was detected. Try again closer to the audio source."), "no-match")
                return
            }
            val track = response.optJSONObject("track")?.let { parseTrack(it, "audio") } ?: error("The server returned an invalid track.")
            addHistory(track)
            update { it.copy(phase = "matched", message = "Song identified.", selected = track, tab = "home", searchResults = emptyList()) }
        } catch (e: Exception) {
            setMessage(e.message ?: "Unable to analyze this recording. Please try again.", "error")
        }
    }

    private fun search(query: String) {
        if (query.trim().length < 2) return
        lifecycleScope.launch {
            update { it.copy(searching = true, searchError = "") }
            try {
                val response = request("/api/search?q=${Uri.encode(query.trim())}", null)
                val tracks = response.optJSONArray("tracks")?.toTrackList("search") ?: emptyList()
                update { it.copy(searchResults = tracks, searching = false, searchError = if (tracks.isEmpty()) "No matching tracks found." else "") }
            } catch (e: Exception) {
                update { it.copy(searching = false, searchError = e.message ?: "Unable to search right now.") }
            }
        }
    }

    private suspend fun request(path: String, body: JSONObject?): JSONObject = withContext(Dispatchers.IO) {
        val url = URL(BuildConfig.API_BASE_URL.trimEnd('/') + path)
        val connection = (url.openConnection() as HttpURLConnection).apply {
            connectTimeout = 15_000
            readTimeout = 45_000
            requestMethod = if (body == null) "GET" else "POST"
            setRequestProperty("Accept", "application/json")
            if (body != null) {
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
            }
        }
        try {
            if (body != null) connection.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            val status = connection.responseCode
            val stream = if (status in 200..299) connection.inputStream else connection.errorStream
            val text = stream?.bufferedReader()?.use { it.readText() }.orEmpty()
            val json = JSONObject(text.ifBlank { "{}" })
            if (status !in 200..299) throw IllegalStateException(json.optString("error", "Server request failed ($status)."))
            json
        } finally {
            connection.disconnect()
        }
    }

    private fun JSONArray.toTrackList(source: String): List<Track> = buildList {
        for (index in 0 until length()) optJSONObject(index)?.let { add(parseTrack(it, source)) }
    }

    private fun parseTrack(json: JSONObject, sourceDefault: String): Track {
        val title = json.optString("title", "Unknown Track")
        val artist = json.optString("artist", "Unknown Artist")
        return Track(
            id = json.optString("id", "${title.lowercase()}-${System.currentTimeMillis()}"),
            title = title,
            artist = artist,
            album = json.optString("album", "Single"),
            releaseYear = json.optString("releaseYear", "Unknown"),
            genre = json.optNullable("genre"),
            durationMs = if (json.has("durationMs") && !json.isNull("durationMs")) json.optLong("durationMs") else null,
            coverUrl = json.optNullable("coverUrl"),
            previewUrl = json.optNullable("previewUrl"),
            downloadUrl = json.optNullable("downloadUrl"),
            license = json.optNullable("license"),
            licenseUrl = json.optNullable("licenseUrl"),
            attribution = json.optNullable("attribution"),
            sourceUrl = json.optNullable("sourceUrl"),
            spotifyUrl = json.optNullable("spotifyUrl") ?: "https://open.spotify.com/search/${Uri.encode("$title $artist")}",
            youtubeUrl = json.optNullable("youtubeUrl") ?: "https://www.youtube.com/results?search_query=${Uri.encode("$title $artist")}",
            appleMusicUrl = json.optNullable("appleMusicUrl"),
            lyricsSnippet = json.optNullable("lyricsSnippet"),
            confidence = if (json.has("confidence") && !json.isNull("confidence")) json.optInt("confidence") else null,
            identifiedAt = json.optString("identifiedAt", SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US).format(Date())),
            source = json.optString("source", sourceDefault),
        )
    }

    private fun JSONObject.optNullable(key: String): String? = optString(key).takeUnless { it.isBlank() || it == "null" }

    private fun addHistory(track: Track) {
        val next = (listOf(track) + uiState.value.history.filterNot { it.title.equals(track.title, true) && it.artist.equals(track.artist, true) }).take(100)
        saveHistory(next)
        update { it.copy(history = next) }
    }

    private fun saveHistory(history: List<Track>) {
        val array = JSONArray()
        history.forEach { track -> array.put(track.toJson()) }
        getSharedPreferences("searche_music_x", MODE_PRIVATE).edit().putString("history", array.toString()).apply()
    }

    private fun Track.toJson() = JSONObject().apply {
        put("id", id); put("title", title); put("artist", artist); put("album", album); put("releaseYear", releaseYear)
        put("genre", genre); put("durationMs", durationMs); put("coverUrl", coverUrl); put("previewUrl", previewUrl); put("downloadUrl", downloadUrl); put("license", license); put("licenseUrl", licenseUrl); put("attribution", attribution); put("sourceUrl", sourceUrl)
        put("spotifyUrl", spotifyUrl); put("youtubeUrl", youtubeUrl); put("appleMusicUrl", appleMusicUrl)
        put("lyricsSnippet", lyricsSnippet); put("confidence", confidence); put("identifiedAt", identifiedAt); put("source", source)
    }

    private fun loadState(): AppState {
        val prefs = getSharedPreferences("searche_music_x", MODE_PRIVATE)
        val history = runCatching { JSONArray(prefs.getString("history", "[]")).toTrackList("audio") }.getOrDefault(emptyList())
        return AppState(
            history = history,
            duration = prefs.getInt("duration", 10).takeIf { it in listOf(6, 10, 15) } ?: 10,
            autoplay = prefs.getBoolean("autoplay", false),
            monochrome = prefs.getBoolean("monochrome", false),
            reduceMotion = prefs.getBoolean("reduceMotion", false),
        )
    }

    private fun persistSettings(duration: Int? = null, autoplay: Boolean? = null, monochrome: Boolean? = null, reduceMotion: Boolean? = null) {
        val prefs = getSharedPreferences("searche_music_x", MODE_PRIVATE).edit()
        duration?.let { prefs.putInt("duration", it) }
        autoplay?.let { prefs.putBoolean("autoplay", it) }
        monochrome?.let { prefs.putBoolean("monochrome", it) }
        reduceMotion?.let { prefs.putBoolean("reduceMotion", it) }
        prefs.apply()
    }

    private fun changeSetting(key: String, value: Boolean) {
        when (key) {
            "autoplay" -> { update { it.copy(autoplay = value) }; persistSettings(autoplay = value) }
            "monochrome" -> { update { it.copy(monochrome = value) }; persistSettings(monochrome = value) }
            "reduceMotion" -> { update { it.copy(reduceMotion = value) }; persistSettings(reduceMotion = value) }
        }
    }

    fun downloadTrack(url: String, title: String, artist: String, license: String?) {
        if (url.isBlank()) return
        runCatching {
            val request = DownloadManager.Request(Uri.parse(url))
                .setTitle(title)
                .setDescription("${artist} · ${license ?: "Openverse"}")
                .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                .setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, "${title.replace(Regex("[^A-Za-z0-9._-]"), "_")}.mp3")
            (getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager).enqueue(request)
        }
    }

    fun openLink(url: String) {
        runCatching { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) }
    }
}

private data class Track(
    val id: String,
    val title: String,
    val artist: String,
    val album: String,
    val releaseYear: String,
    val genre: String? = null,
    val durationMs: Long? = null,
    val coverUrl: String? = null,
    val previewUrl: String? = null,
    val downloadUrl: String? = null,
    val license: String? = null,
    val licenseUrl: String? = null,
    val attribution: String? = null,
    val sourceUrl: String? = null,
    val spotifyUrl: String,
    val youtubeUrl: String,
    val appleMusicUrl: String? = null,
    val lyricsSnippet: String? = null,
    val confidence: Int? = null,
    val identifiedAt: String,
    val source: String,
)

private data class AppState(
    val tab: String = "home",
    val phase: String = "idle",
    val message: String = "Tap the circle to start listening.",
    val progress: Float = 0f,
    val elapsed: Int = 0,
    val duration: Int = 10,
    val history: List<Track> = emptyList(),
    val searchResults: List<Track> = emptyList(),
    val searching: Boolean = false,
    val searchError: String = "",
    val selected: Track? = null,
    val autoplay: Boolean = false,
    val monochrome: Boolean = false,
    val reduceMotion: Boolean = false,
    val confirmClear: Boolean = false,
)

@Composable
private fun SearcheMusicApp(
    state: AppState,
    onTab: (String) -> Unit,
    onListen: () -> Unit,
    onCancel: () -> Unit,
    onUpload: () -> Unit,
    onSearch: (String) -> Unit,
    onSelectTrack: (Track) -> Unit,
    onBack: () -> Unit,
    onDelete: (String) -> Unit,
    onClearHistory: () -> Unit,
    onDuration: (Int) -> Unit,
    onSetting: (String, Boolean) -> Unit,
) {
    val activity = LocalContext.current as MainActivity
    Scaffold(
        containerColor = Amoled,
        contentWindowInsets = WindowInsets.navigationBars,
        topBar = {
            Row(Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(34.dp).clip(CircleShape).background(Green), contentAlignment = Alignment.Center) { Text("♫", color = Amoled, fontSize = 21.sp, fontWeight = FontWeight.Bold) }
                Spacer(Modifier.width(10.dp))
                Text("Music X", fontSize = 20.sp, fontWeight = FontWeight.Bold, color = Color.White)
                Spacer(Modifier.weight(1f))
                Text(when (state.tab) { "history" -> "Histórico"; "settings" -> "Configurações"; else -> "" }, color = Muted, fontSize = 13.sp)
            }
        },
        bottomBar = {
            NavigationBar(containerColor = Color(0xFF0B0B0E), contentColor = Muted) {
                listOf("home" to "Descobrir", "history" to "Biblioteca", "settings" to "Ajustes").forEach { (tab, label) ->
                    NavigationBarItem(
                        selected = state.tab == tab,
                        onClick = { onTab(tab) },
                        icon = { Text(when (tab) { "home" -> "◉"; "history" -> "◷"; else -> "⚙" }, fontSize = 18.sp) },
                        label = { Text(label, fontSize = 11.sp) },
                        alwaysShowLabel = true,
                    )
                }
            }
        },
    ) { padding ->
        Box(Modifier.fillMaxSize().padding(padding).background(Amoled)) {
            when (state.tab) {
                "history" -> HistoryScreen(state, onSelectTrack, onDelete, onClearHistory, onListen)
                "settings" -> SettingsScreen(state, onDuration, onSetting, onClearHistory)
                else -> HomeScreen(state, onListen, onCancel, onUpload, onSearch, onSelectTrack, onBack, activity::openLink)
            }
        }
    }
}

@Composable
private fun HomeScreen(
    // Openverse downloads are only exposed for results carrying an explicit license URL.
    state: AppState,
    onListen: () -> Unit,
    onCancel: () -> Unit,
    onUpload: () -> Unit,
    onSearch: (String) -> Unit,
    onSelectTrack: (Track) -> Unit,
    onBack: () -> Unit,
    openLink: (String) -> Unit,
) {
    val activity = LocalContext.current as MainActivity
    var query by remember { mutableStateOf("") }
    val listening = state.phase == "listening"
    val analyzing = state.phase == "analyzing"
    val transition = rememberInfiniteTransition(label = "equalizer")
    val animatedMotion by transition.animateFloat(
        initialValue = 0.35f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(tween(720), RepeatMode.Reverse),
        label = "equalizer-height",
    )
    val motion = if (state.reduceMotion) 0.65f else animatedMotion
    LaunchedEffect(state.selected) {
        if (state.selected == null && state.searchResults.isEmpty()) onSearch("pop brasil")
    }

    LazyColumn(
        Modifier.fillMaxSize().padding(horizontal = 20.dp),
        horizontalAlignment = Alignment.Start,
        verticalArrangement = Arrangement.spacedBy(18.dp),
    ) {
        if (state.selected != null) {
            item {
                Column(Modifier.fillMaxWidth().padding(top = 6.dp), horizontalAlignment = Alignment.Start) {
                    TextButton(onClick = onBack, modifier = Modifier.align(Alignment.Start)) { Text("‹  Voltar", color = Muted) }
                    TrackArtwork(state.selected, Modifier.size(275.dp).align(Alignment.CenterHorizontally), monochrome = state.monochrome)
                    Spacer(Modifier.height(18.dp))
                    Text(state.selected.title, fontSize = 26.sp, fontWeight = FontWeight.Medium, color = Color.White)
                    Text(state.selected.artist, color = Muted, fontSize = 16.sp)
                    Text("${state.selected.album}  ·  ${state.selected.releaseYear}", color = Muted, fontSize = 12.sp, modifier = Modifier.padding(top = 8.dp))
                    state.selected.lyricsSnippet?.takeIf { it.isNotBlank() }?.let { Text("“$it”", color = Color.LightGray, modifier = Modifier.padding(top = 20.dp)) }
                    AudioPreviewPlayer(state.selected.previewUrl, if (state.selected.source == "openverse") "TOCAR FAIXA" else "TOCAR PRÉVIA")
                    Row(Modifier.padding(top = 24.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        OutlinedButton(onClick = { openLink(state.selected.spotifyUrl) }) { Text("Spotify") }
                        OutlinedButton(onClick = { openLink(state.selected.youtubeUrl) }) { Text("YouTube") }
                        state.selected.appleMusicUrl?.let { url -> OutlinedButton(onClick = { openLink(url) }) { Text("Apple Music") } }
                    }
                    Button(onClick = { openLink(state.selected.appleMusicUrl ?: state.selected.spotifyUrl) }, modifier = Modifier.fillMaxWidth().padding(top = 18.dp), colors = ButtonDefaults.buttonColors(containerColor = Green, contentColor = Amoled)) {
                        Text("Abrir para ouvir ou baixar")
                    }
                    if (state.selected.downloadUrl != null) {
                        Button(onClick = { activity.downloadTrack(state.selected.downloadUrl ?: "", state.selected.title, state.selected.artist, state.selected.license) }, modifier = Modifier.fillMaxWidth().padding(top = 10.dp), colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF242424), contentColor = Color.White)) { Text("Baixar faixa") }
                        Text("Licença: ${state.selected.license ?: "ver origem"}", color = Muted, fontSize = 11.sp, modifier = Modifier.padding(top = 6.dp))
                        state.selected.attribution?.let { Text(it, color = Muted, fontSize = 10.sp, modifier = Modifier.padding(top = 4.dp)) }
                        state.selected.licenseUrl?.let { TextButton(onClick = { openLink(it) }) { Text("Ver licença", color = Green) } }
                        state.selected.sourceUrl?.let { TextButton(onClick = { openLink(it) }) { Text("Abrir origem", color = Muted) } }
                    } else Text("O download completo é feito no app oficial da plataforma.", color = Muted, fontSize = 11.sp, modifier = Modifier.padding(top = 6.dp))
                    state.selected.confidence?.let { Text("Confiança da identificação · $it%", color = Muted, fontSize = 12.sp, modifier = Modifier.padding(top = 18.dp)) }
                }
            }
        } else {
            item {
                Column(Modifier.fillMaxWidth().padding(top = 14.dp)) {
                    Text("BIBLIOTECA DE MÚSICA", color = Green, fontSize = 11.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.5.sp)
                    Text("Início", fontSize = 29.sp, fontWeight = FontWeight.Bold, color = Color.White, modifier = Modifier.padding(top = 5.dp))
                    Text("Encontre uma faixa ou descubra o som ao seu redor.", color = Muted, fontSize = 13.sp, modifier = Modifier.padding(top = 4.dp))
                }
            }

            if (state.searchResults.isNotEmpty()) {
                item {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("Acesso rápido", color = Color.White, fontSize = 20.sp, fontWeight = FontWeight.Bold)
                        state.searchResults.take(8).chunked(2).forEach { pair ->
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                pair.forEach { track ->
                                    Row(Modifier.weight(1f).clip(RoundedCornerShape(8.dp)).background(Color(0xFF17171B)).clickable { onSelectTrack(track) }, verticalAlignment = Alignment.CenterVertically) {
                                        TrackArtwork(track, Modifier.size(48.dp), state.monochrome)
                                        Text(track.title, color = Color.White, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, maxLines = 2, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(horizontal = 8.dp))
                                    }
                                }
                                if (pair.size == 1) Spacer(Modifier.weight(1f))
                            }
                        }
                    }
                }
            }

            item {
                Column(
                    Modifier.fillMaxWidth().clip(RoundedCornerShape(24.dp)).background(Color(0xFF102019)).clickable(enabled = !listening && !analyzing, onClick = onListen).padding(20.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text("IDENTIFICAR PELO SOM", color = Green, fontSize = 10.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.2.sp)
                            Text(if (listening) "Estou ouvindo…" else if (analyzing) "Analisando…" else "O que está tocando?", color = Color.White, fontSize = 23.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 5.dp))
                            Text(if (listening) "${state.elapsed}s de ${state.duration}s · toque em cancelar para parar" else "Use o microfone para reconhecer uma música", color = Muted, fontSize = 12.sp, modifier = Modifier.padding(top = 4.dp))
                        }
                        Box(Modifier.size(58.dp).clip(CircleShape).background(Green), contentAlignment = Alignment.Center) {
                            if (analyzing) CircularProgressIndicator(Modifier.size(25.dp), color = Green, strokeWidth = 2.dp)
                            else if (listening) Text("■", color = Green, fontSize = 21.sp)
                            else Row(Modifier.height(25.dp), horizontalArrangement = Arrangement.spacedBy(3.dp), verticalAlignment = Alignment.CenterVertically) {
                                listOf(0.45f, 0.8f, 1f, 0.72f, 0.4f).forEachIndexed { index, height ->
                                    Box(Modifier.width(3.dp).height((10 + 14 * height * (if (index % 2 == 0) motion else 1.35f - motion / 2)).dp).clip(CircleShape).background(Amoled))
                                }
                            }
                        }
                    }
                    if (listening) {
                        androidx.compose.material3.LinearProgressIndicator(progress = { state.progress }, modifier = Modifier.fillMaxWidth().height(4.dp).clip(CircleShape), color = Amoled, trackColor = Amoled.copy(alpha = 0.16f))
                        TextButton(onClick = onCancel, modifier = Modifier.align(Alignment.End)) { Text("Cancelar gravação", color = Amoled, fontWeight = FontWeight.SemiBold) }
                    } else if (analyzing) {
                        androidx.compose.material3.LinearProgressIndicator(modifier = Modifier.fillMaxWidth().height(4.dp).clip(CircleShape), color = Amoled, trackColor = Amoled.copy(alpha = 0.16f))
                    } else {
                        Text("TOQUE PARA COMEÇAR  →", color = Green, fontSize = 10.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.sp)
                    }
                }
            }

            item {
                Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(22.dp)).background(Card).padding(16.dp)) {
                    Text("BUSCAR MÚSICA", color = Color.White, fontSize = 17.sp, fontWeight = FontWeight.SemiBold)
                    Text("Por nome da faixa ou artista", color = Muted, fontSize = 12.sp, modifier = Modifier.padding(top = 3.dp, bottom = 12.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        OutlinedTextField(value = query, onValueChange = { query = it }, modifier = Modifier.weight(1f), singleLine = true, label = { Text("Música ou artista") }, shape = RoundedCornerShape(14.dp))
                        Button(onClick = { onSearch(query) }, enabled = query.trim().length >= 2 && !state.searching, colors = ButtonDefaults.buttonColors(containerColor = Green, contentColor = Amoled)) { Text(if (state.searching) "…" else "Buscar") }
                    }
                    TextButton(onClick = onUpload, modifier = Modifier.align(Alignment.Start)) { Text("Escolher arquivo de áudio", color = Muted) }
                }
            }

            item {
                Column {
                    Text("Explorar por estilo", color = Color.White, fontSize = 18.sp, fontWeight = FontWeight.SemiBold)
                    Row(Modifier.padding(top = 10.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf("MPB", "Pop", "Rock", "Sertanejo").forEach { genre ->
                            TextButton(onClick = { query = genre; onSearch(genre) }, modifier = Modifier.clip(CircleShape).background(Card)) {
                                Text(genre, color = if (query.equals(genre, true)) Green else Color.White, fontSize = 12.sp)
                            }
                        }
                    }
                }
            }

            if (state.searchError.isNotBlank()) item { Text(state.searchError, color = Muted, modifier = Modifier.padding(top = 2.dp)) }
            if (state.searching && state.searchResults.isEmpty()) {
                item {
                    Row(Modifier.fillMaxWidth().padding(vertical = 8.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        CircularProgressIndicator(Modifier.size(18.dp), color = Green, strokeWidth = 2.dp)
                        Text("Carregando sugestões para você…", color = Muted, fontSize = 12.sp)
                    }
                }
            }
            if (state.searchResults.isNotEmpty()) {
                item {
                    Column {
                        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text("Descobertas para você", color = Color.White, fontSize = 18.sp, fontWeight = FontWeight.SemiBold)
                                Text("Novas faixas para explorar", color = Muted, fontSize = 12.sp, modifier = Modifier.padding(top = 2.dp))
                            }
                            Text("${state.searchResults.size} faixas", color = Green, fontSize = 11.sp)
                        }
                        LazyRow(Modifier.padding(top = 12.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                            items(state.searchResults.take(12), key = { "featured-${it.id}" }) { track ->
                                Column(Modifier.width(142.dp).clickable { onSelectTrack(track) }, verticalArrangement = Arrangement.spacedBy(5.dp)) {
                                    TrackArtwork(track, Modifier.size(142.dp), state.monochrome)
                                    Text(track.title, color = Color.White, fontSize = 13.sp, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    Text(track.artist, color = Muted, fontSize = 11.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                }
                            }
                        }
                    }
                }
            }

            if (state.history.isNotEmpty()) {
                item {
                    Column {
                        Text("Descobertas recentes", color = Color.White, fontSize = 18.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(bottom = 4.dp))
                        state.history.take(4).forEach { track -> TrackRow(track, state.monochrome) { onSelectTrack(track) } }
                    }
                }
            }
        }
        item { Spacer(Modifier.height(12.dp)) }
    }
}

@Composable
private fun HistoryScreen(state: AppState, onSelect: (Track) -> Unit, onDelete: (String) -> Unit, onClear: () -> Unit, onListen: () -> Unit) {
    var filter by remember { mutableStateOf("") }
    val filtered = state.history.filter { filter.isBlank() || it.title.contains(filter, true) || it.artist.contains(filter, true) || it.album.contains(filter, true) }
    Column(Modifier.fillMaxSize().padding(horizontal = 20.dp)) {
        Row(Modifier.fillMaxWidth().padding(vertical = 14.dp), verticalAlignment = Alignment.CenterVertically) {
            Column { Text("Histórico", color = Color.White, fontSize = 26.sp, fontWeight = FontWeight.Medium); Text("${state.history.size} faixas", color = Muted, fontSize = 12.sp) }
            Spacer(Modifier.weight(1f))
            if (state.history.isNotEmpty()) TextButton(onClick = onClear) { Text("Apagar tudo", color = Muted) }
        }
        if (state.history.isEmpty()) {
            Column(Modifier.fillMaxSize(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
                Text("Nenhuma música identificada ainda", color = Color.White, fontSize = 18.sp)
                Text("As músicas que você descobrir vão aparecer aqui.", color = Muted, modifier = Modifier.padding(top = 8.dp))
                Button(onClick = onListen, modifier = Modifier.padding(top = 16.dp), colors = ButtonDefaults.buttonColors(containerColor = Color.White, contentColor = Amoled)) { Text("Identificar uma música") }
            }
        } else {
            OutlinedTextField(value = filter, onValueChange = { filter = it }, modifier = Modifier.fillMaxWidth(), singleLine = true, label = { Text("Filtrar histórico") })
            LazyColumn { items(filtered, key = { it.id }) { track ->
                Row(verticalAlignment = Alignment.CenterVertically) {
                    TrackRow(track, state.monochrome) { onSelect(track) }
                    TextButton(onClick = { onDelete(track.id) }) { Text("×", color = Muted, fontSize = 22.sp) }
                }
            } }
        }
    }
}

@Composable
private fun SettingsScreen(state: AppState, onDuration: (Int) -> Unit, onSetting: (String, Boolean) -> Unit, onClearHistory: () -> Unit) {
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 20.dp)) {
        Text("Configurações", color = Color.White, fontSize = 26.sp, fontWeight = FontWeight.Medium, modifier = Modifier.padding(top = 14.dp))
        Text("Preferências de áudio e aparência", color = Muted, fontSize = 13.sp, modifier = Modifier.padding(top = 4.dp, bottom = 22.dp))
        SettingsCard {
            Text("Duração da escuta", color = Color.White, fontWeight = FontWeight.Medium)
            Text("Tempo do trecho analisado", color = Muted, fontSize = 12.sp, modifier = Modifier.padding(top = 4.dp, bottom = 12.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { listOf(6, 10, 15).forEach { duration ->
                if (state.duration == duration) Button(onClick = { onDuration(duration) }, colors = ButtonDefaults.buttonColors(containerColor = Color.White, contentColor = Amoled)) { Text("${duration}s") }
                else OutlinedButton(onClick = { onDuration(duration) }) { Text("${duration}s") }
            } }
        }
        SettingsCard { SettingToggle("Reproduzir prévia automaticamente", "Tocar uma prévia depois de encontrar a música", state.autoplay) { onSetting("autoplay", it) } }
        SettingsCard { SettingToggle("Capas em preto e branco", "Mostrar capas dos álbuns em tons de cinza", state.monochrome) { onSetting("monochrome", it) } }
        SettingsCard { SettingToggle("Reduzir animações", "Diminuir efeitos animados", state.reduceMotion) { onSetting("reduceMotion", it) } }
        SettingsCard {
            Text("Músicas salvas", color = Color.White, fontWeight = FontWeight.Medium)
            Text("${state.history.size} músicas salvas neste aparelho", color = Muted, fontSize = 12.sp, modifier = Modifier.padding(top = 5.dp))
            if (state.history.isNotEmpty()) TextButton(onClick = onClearHistory, modifier = Modifier.padding(top = 6.dp)) { Text("Apagar histórico", color = Color.White) }
        }
    }
}

@Composable
private fun SettingToggle(title: String, description: String, checked: Boolean, onChange: (Boolean) -> Unit) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) { Text(title, color = Color.White, fontWeight = FontWeight.Medium); Text(description, color = Muted, fontSize = 12.sp, modifier = Modifier.padding(top = 4.dp)) }
        Switch(checked = checked, onCheckedChange = onChange)
    }
}

@Composable
private fun SettingsCard(content: @Composable () -> Unit) {
    Column(Modifier.fillMaxWidth().padding(bottom = 12.dp).clip(RoundedCornerShape(18.dp)).background(Card).padding(16.dp)) { content() }
}

@Composable
private fun AudioPreviewPlayer(previewUrl: String?, buttonLabel: String = "TOCAR PRÉVIA") {
    val context = LocalContext.current
    var player by remember(previewUrl) { mutableStateOf<MediaPlayer?>(null) }
    var playing by remember(previewUrl) { mutableStateOf(false) }
    var loading by remember(previewUrl) { mutableStateOf(false) }
    var error by remember(previewUrl) { mutableStateOf(false) }

    DisposableEffect(previewUrl) {
        onDispose { player?.release() }
    }

    Column(Modifier.fillMaxWidth().padding(top = 20.dp).clip(RoundedCornerShape(18.dp)).background(Card).padding(14.dp)) {
        Text(if (buttonLabel.contains("FAIXA")) "CATÁLOGO OPENVERSE" else "PRÉVIA NO APP", color = Green, fontSize = 10.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.2.sp)
        Row(Modifier.fillMaxWidth().padding(top = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            Button(
                onClick = {
                    val current = player
                    if (current == null && !previewUrl.isNullOrBlank()) {
                        val nextPlayer = MediaPlayer()
                        try {
                            nextPlayer.setDataSource(context, Uri.parse(previewUrl))
                            nextPlayer.setOnPreparedListener { prepared ->
                                loading = false
                                error = false
                                playing = true
                                prepared.start()
                            }
                            nextPlayer.setOnCompletionListener { completed ->
                                playing = false
                                loading = false
                                player = null
                                completed.release()
                            }
                            nextPlayer.setOnErrorListener { failedPlayer, _, _ ->
                                loading = false
                                playing = false
                                error = true
                                player = null
                                failedPlayer.release()
                                true
                            }
                            player = nextPlayer
                            loading = true
                            error = false
                            nextPlayer.prepareAsync()
                        } catch (_: Exception) {
                            player = null
                            loading = false
                            error = true
                            nextPlayer.release()
                        }
                    } else if (current != null && playing) {
                        current.pause()
                        playing = false
                    } else if (current != null) {
                        current.start()
                        playing = true
                    }
                },
                enabled = !previewUrl.isNullOrBlank() && !loading,
                colors = ButtonDefaults.buttonColors(containerColor = Green, contentColor = Amoled),
            ) {
                Text(if (loading) "Carregando…" else if (playing) "Pausar prévia" else "▶  ${buttonLabel.lowercase().replaceFirstChar { it.uppercase() }}")
            }
            Text("Streaming de áudio direto", color = Muted, fontSize = 11.sp, modifier = Modifier.padding(start = 10.dp))
        }
        Text(
            when {
                previewUrl.isNullOrBlank() -> "Esta faixa não tem prévia disponível."
                error -> "Não foi possível carregar a prévia. Tente novamente."
                else -> if (buttonLabel.contains("FAIXA")) "Áudio aberto pelo Openverse. Confira a licença antes de reutilizar." else "Prévia fornecida cortesia do iTunes."
            },
            color = Muted,
            fontSize = 11.sp,
            modifier = Modifier.padding(top = 6.dp),
        )
    }
}

@Composable
private fun TrackRow(track: Track, monochrome: Boolean, onClick: () -> Unit) {
    Row(Modifier.fillMaxWidth().clickable(onClick = onClick).padding(vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
        TrackArtwork(track, Modifier.size(58.dp), monochrome)
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) {
            Text(track.title, color = Color.White, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(track.artist, color = Muted, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(track.album, color = Muted, fontSize = 11.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        Text("›", color = Muted, fontSize = 24.sp, modifier = Modifier.padding(start = 8.dp))
    }
    Divider(color = Line)
}

@Composable
private fun TrackArtwork(track: Track, modifier: Modifier = Modifier, monochrome: Boolean = false) {
    Box(modifier.clip(RoundedCornerShape(14.dp)).background(Color(0xFF1A1A1A)), contentAlignment = Alignment.Center) {
        if (!track.coverUrl.isNullOrBlank()) AsyncImage(model = track.coverUrl, contentDescription = "Album artwork for ${track.title}", modifier = Modifier.fillMaxSize())
        else Text(track.title.take(1).uppercase(), color = Muted, fontSize = 24.sp, fontWeight = FontWeight.Medium)
    }
}
