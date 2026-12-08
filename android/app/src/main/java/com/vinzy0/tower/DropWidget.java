package com.vinzy0.tower;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.util.Log;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.text.ParseException;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;

public class DropWidget extends AppWidgetProvider {
    private static final int REST = 0, WAITING = 1, CLEARED = 2;
    private static final int[] BACKGROUNDS = {R.drawable.widget_bg_rest, R.drawable.widget_bg_waiting, R.drawable.widget_bg_cleared};
    private static final int[] CRATES = {R.drawable.widget_crate_sleepy, R.drawable.widget_crate_closed, R.drawable.widget_crate_open};
    private static final int MAX_DOTS = 7;

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.drop_widget);
        Intent open = new Intent(context, MainActivity.class);
        views.setOnClickPendingIntent(android.R.id.background,
                PendingIntent.getActivity(context, 0, open, PendingIntent.FLAG_IMMUTABLE));

        String title = context.getString(R.string.widget_open);
        String subtitle = context.getString(R.string.widget_view_drops);
        int look = REST, done = 0, goal = 0;
        String json = context.getSharedPreferences("TowerWidget", Context.MODE_PRIVATE)
                .getString("state", null);
        if (json != null) {
            try {
                JSONObject state = new JSONObject(json);
                SimpleDateFormat dayFormat = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
                String today = dayFormat.format(new Date());
                subtitle = context.getString(R.string.widget_streak, state.getInt("height"));
                JSONArray schedule = state.getJSONArray("schedule");
                for (int i = 0; i < schedule.length(); i++) {
                    JSONObject drop = schedule.getJSONObject(i);
                    String day = drop.getString("day");
                    int relativeDay = day.compareTo(today);
                    boolean cleared = drop.getBoolean("cleared");
                    if (relativeDay == 0) {
                        look = cleared ? CLEARED : WAITING;
                        title = context.getString(cleared ? R.string.widget_cleared : R.string.widget_waiting);
                        if (!cleared) {
                            // Drops expire at local midnight. The widget refreshes every 30 minutes, so whole hours are honest.
                            int hoursLeft = 24 - Calendar.getInstance().get(Calendar.HOUR_OF_DAY);
                            subtitle = hoursLeft <= 1
                                    ? context.getString(R.string.widget_expires_soon)
                                    : context.getString(R.string.widget_expires, hoursLeft);
                        }
                        break;
                    }
                    if (relativeDay > 0 && !cleared) {
                        Calendar tomorrow = Calendar.getInstance();
                        tomorrow.add(Calendar.DAY_OF_MONTH, 1);
                        title = day.equals(dayFormat.format(tomorrow.getTime()))
                                ? context.getString(R.string.widget_next_tomorrow)
                                : context.getString(R.string.widget_next,
                                        new SimpleDateFormat("EEE", Locale.US).format(dayFormat.parse(day)));
                        break;
                    }
                }
                // Older app versions wrote no week, so the row stays hidden.
                JSONObject week = state.optJSONObject("week");
                if (week != null) {
                    goal = week.getInt("goal");
                    // Written before this Monday: nothing is done in the new week yet.
                    boolean thisWeek = monday(state.optLong("updatedAt")) == monday(System.currentTimeMillis());
                    done = thisWeek ? week.getInt("done") : 0;
                    // A quiet day still nags while the week is short.
                    if (look == REST && done < goal) subtitle = context.getString(R.string.widget_more, goal - done);
                }
            } catch (JSONException | ParseException error) {
                Log.w("DropWidget", "Could not read widget state", error);
            }
        }
        // Launchers can apply updates to the previous view without inflating the layout again,
        // so every field is set on every update.
        show(context, views, look, title, subtitle, done, goal);
        manager.updateAppWidget(ids, views);
    }

    private static void show(Context context, RemoteViews views, int look, String title, String subtitle,
                             int done, int goal) {
        boolean pastel = look != REST;
        int text = context.getColor(pastel ? R.color.widget_ink : R.color.widget_text);
        int muted = context.getColor(pastel ? R.color.widget_ink_muted : R.color.widget_text_muted);
        int dotColor = context.getColor(pastel ? R.color.widget_ink : R.color.widget_healthy);

        views.setInt(android.R.id.background, "setBackgroundResource", BACKGROUNDS[look]);
        views.setImageViewResource(R.id.widget_icon, CRATES[look]);
        views.setTextViewText(R.id.widget_title, title);
        views.setTextColor(R.id.widget_title, text);
        views.setTextViewText(R.id.widget_subtitle, subtitle);
        views.setTextColor(R.id.widget_subtitle, muted);

        String description = title + ". " + subtitle;
        views.removeAllViews(R.id.widget_dots);
        if (goal > 0) {
            for (int i = 0; i < Math.min(goal, MAX_DOTS); i++) {
                RemoteViews dot = new RemoteViews(context.getPackageName(), R.layout.drop_widget_dot);
                dot.setImageViewResource(R.id.widget_dot, i < done ? R.drawable.widget_dot_full : R.drawable.widget_dot_empty);
                dot.setInt(R.id.widget_dot, "setColorFilter", dotColor);
                views.addView(R.id.widget_dots, dot);
            }
            String week = context.getString(R.string.widget_week, done, goal);
            views.setTextViewText(R.id.widget_week_label, week);
            views.setTextColor(R.id.widget_week_label, muted);
            description += ". " + week;
        }
        views.setViewVisibility(R.id.widget_week, goal > 0 ? View.VISIBLE : View.GONE);
        views.setContentDescription(android.R.id.background, description);
    }

    /** Monday 00:00 of the week containing time, device local time (matches weekStart in tower.ts). */
    private static long monday(long time) {
        Calendar day = Calendar.getInstance();
        day.setTimeInMillis(time);
        day.set(Calendar.HOUR_OF_DAY, 0);
        day.set(Calendar.MINUTE, 0);
        day.set(Calendar.SECOND, 0);
        day.set(Calendar.MILLISECOND, 0);
        day.add(Calendar.DAY_OF_MONTH, -((day.get(Calendar.DAY_OF_WEEK) + 5) % 7));
        return day.getTimeInMillis();
    }
}
