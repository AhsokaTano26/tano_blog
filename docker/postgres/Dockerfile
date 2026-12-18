FROM postgres:16-alpine3.25

# Keep the official entrypoint, PGDATA and postgres user. Its only use of
# gosu is "gosu postgres <command>", which Alpine's su-exec supports directly.
RUN apk upgrade --no-cache && \
    apk add --no-cache su-exec && \
    rm /usr/local/bin/gosu

# Record removal of the old binary in its own layer before restoring the name.
# /usr/local/bin/su-exec in the upstream image is itself an alias for gosu.
RUN ln -s /sbin/su-exec /usr/local/bin/gosu && \
    test "$(gosu postgres id -u)" = "$(id -u postgres)"
