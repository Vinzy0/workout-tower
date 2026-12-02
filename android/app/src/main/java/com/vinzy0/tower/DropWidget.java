package com.vinzy0.tower;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.util.Log;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.text.ParseException;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

public class DropWidget extends AppWidgetProvider {
    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.drop_widget);
        Intent open = new Intent(context, MainActivity.class);
        views.setOnClickPendingIntent(android.R.id.background,
                PendingIntent.getActivity(context, 0, open, PendingIntent.FLAG_IMMUTABLE));
        // Launchers can apply updates to the previous view without inflating the layout again.
        views.setImageViewResource(R.id.widget_icon, R.drawable.widget_crate);
        views.setTextViewText(R.id.widget_title, context.getString(R.string.widget_open));
        views.setTextViewText(R.id.widget_subtitle, context.getString(R.string.widget_view_drops));

        String state = context.getSharedPreferences("TowerWidget", Context.MODE_PRIVATE)
                .getString("state", null);
        if (state != null) {
            try {
                showState(context, views, new JSONObject(state));
            } catch (JSONException | ParseException error) {
                Log.w("DropWidget", "Could not read widget state", error);
            }
        }
        manager.updateAppWidget(ids, views);
    }

    private void showState(Context context, RemoteViews views, JSONObject state)
            throws JSONException, ParseException {
        SimpleDateFormat dayFormat = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
        String today = dayFormat.format(new Date());
        String title = context.getString(R.string.widget_open);
        String subtitle = context.getString(R.string.widget_streak, state.getInt("height"));
        JSONArray schedule = state.getJSONArray("schedule");

        for (int i = 0; i < schedule.length(); i++) {
            JSONObject drop = schedule.getJSONObject(i);
            String day = drop.getString("day");
            int relativeDay = day.compareTo(today);
            boolean cleared = drop.getBoolean("cleared");
            if (relativeDay == 0) {
                title = context.getString(cleared ? R.string.widget_cleared : R.string.widget_waiting);
                if (cleared) {
                    views.setImageViewResource(R.id.widget_icon, R.drawable.widget_check);
                } else {
                    subtitle = context.getString(R.string.widget_expires);
                }
                break;
            }
            if (relativeDay > 0 && !cleared) {
                String weekday = new SimpleDateFormat("EEE", Locale.US).format(dayFormat.parse(day));
                title = context.getString(R.string.widget_next, weekday);
                break;
            }
        }
        views.setTextViewText(R.id.widget_title, title);
        views.setTextViewText(R.id.widget_subtitle, subtitle);
    }
}
