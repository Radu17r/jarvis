package com.exemplu.mybank;

import android.app.Activity;
import android.os.Bundle;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

public class Ecran extends Activity {
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        LinearLayout l = new LinearLayout(this); l.setOrientation(LinearLayout.VERTICAL); l.setPadding(60, 200, 60, 60);
        TextView t = new TextView(this); t.setText("Sold SECRET-9876: 12.345,67 lei"); l.addView(t);
        Button p = new Button(this); p.setText("Transferă"); p.setOnClickListener(v -> t.setText("APASAT")); l.addView(p);
        setContentView(l);
    }
}
