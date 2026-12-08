# How the hitsounds here were made. The OGG copies (most browsers) were
# encoded from the original 32-bit float WAVs; the WAV copies (Safari) were
# then stored as 16-bit PCM, half the size (the few samples over full scale
# are clipped). Only the samples scripts/initgame.js loads are kept.
for f in {normal,soft,drum}-{hitnormal,hitwhistle,hitfinish,hitclap,slidertick}; do
    ffmpeg -i $f.wav $f.ogg
    ffmpeg -i $f.wav -c:a pcm_s16le -map_metadata -1 -fflags +bitexact s16/$f.wav
done
ffmpeg -i combobreak.ogg -vn combobreak.wav
