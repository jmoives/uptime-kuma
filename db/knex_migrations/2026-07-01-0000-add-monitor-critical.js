/*
 * [fork:degraded] Add the `critical` flag to monitors.
 *
 * A monitor is "critical" by default (value = 1), which preserves the exact
 * upstream behaviour for every existing monitor: when it fails it goes DOWN
 * (red). A non-critical monitor (value = 0) is displayed as DEGRADED (orange)
 * instead of DOWN when it fails.
 *
 * This migration is purely additive so it will never conflict with upstream
 * schema migrations.
 */
exports.up = function (knex) {
    return knex.schema.alterTable("monitor", function (table) {
        table.boolean("critical").notNullable().defaultTo(true);
    });
};

exports.down = function (knex) {
    return knex.schema.alterTable("monitor", function (table) {
        table.dropColumn("critical");
    });
};
